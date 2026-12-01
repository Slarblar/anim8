import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({
  rows: new Map<string, string>(),
  admin: true,
  folder: vi.fn(),
  notes: vi.fn(),
  comment: vi.fn(),
  finalLink: vi.fn(),
}));

vi.mock('./auth-guards', () => ({ requireAdminSession: async () => (state.admin ? { email: 'admin@example.org' } : null) }));
vi.mock('next/cache', () => ({ unstable_noStore: () => {} }));
vi.mock('./kv', () => ({
  getKv: () => ({
    get: async (key: string) => JSON.parse(state.rows.get(key) ?? 'null'),
    set: async (key: string, value: unknown, opts?: { nx?: boolean }) => {
      if (opts?.nx && state.rows.has(key)) return null;
      state.rows.set(key, JSON.stringify(value));
      return 'OK';
    },
    del: async (key: string) => state.rows.delete(key),
    mget: async (...keys: string[]) => keys.map((key) => JSON.parse(state.rows.get(key) ?? 'null')),
    eval: async (_script: string, [key]: string[], args: string[]) => {
      const raw = state.rows.get(key);
      if (!args.length) return raw ? 'raw:' + raw : null;
      if (raw !== args[0]) return 0;
      state.rows.set(key, args[1]);
      return 1;
    },
  }),
}));
vi.mock('./asana', () => ({
  addBriefReferenceComment: state.comment,
  appendTaskNotes: state.notes,
  setTaskFinalLink: state.finalLink,
  getTaskFolderSource: async () => ({ name: 'Storyboard', notes: 'Episode boards', permalinkUrl: 'https://app.asana.com/0/0/task1' }),
  createBriefSubtask: vi.fn(),
  createClientSubmission: vi.fn(),
}));
vi.mock('./drive', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./drive')>()),
  createBriefFolder: state.folder,
  GoogleDriveOps: class {},
  makeClaudeClassifier: () => async () => ({}),
}));

import { PATCH } from '../app/api/admin/clients/[slug]/route';
import { fileSubmittedBrief, generateTaskFolder, getBriefFolders } from './client-drive-folders';
import { getClientBySlug, type ClientRecord } from './client-registry';
import { createDraftState } from './conversational-brief-store';

const ID = '1AbCdEfGhIjKlMnOpQrStUv';

function patch(driveFiling: unknown) {
  const request = new NextRequest('https://example.org/api/admin/clients/acme', {
    method: 'PATCH',
    body: JSON.stringify({ action: 'setDriveFiling', driveFiling }),
  });
  return PATCH(request, { params: { slug: 'acme' } });
}

function confirmedDraft() {
  const draft = createDraftState('acme');
  draft.brief.title.value = 'Holiday menu';
  draft.brief.attachments = [
    { id: 'a1', name: 'logo.png', url: 'https://x.blob.vercel-storage.com/a', role: 'reference', status: 'uploaded' },
    { id: 'a2', name: 'logo.png', url: 'https://x.blob.vercel-storage.com/b', role: 'reference', status: 'uploaded' },
  ];
  draft.sync = {
    ...draft.sync,
    status: 'confirmed',
    submissionId: 'request_1',
    parentTaskGid: 'task1',
    permalinkUrl: 'https://app.asana.com/0/0/task1',
  };
  return draft;
}

const filed = {
  folderId: 'f1',
  folderName: '20261201_HolidayMenu',
  folderUrl: 'https://drive.google.com/drive/folders/f1',
  needsReview: false,
  reused: false,
};

beforeEach(() => {
  state.rows.clear();
  state.admin = true;
  state.folder.mockReset();
  state.notes.mockReset();
  state.comment.mockReset();
  state.finalLink.mockReset();
  delete process.env.DESIGN_DRIVE_ID;
  state.rows.set(
    'client-portal:acme',
    JSON.stringify({ slug: 'acme', displayName: 'Acme', active: true, filters: [], createdAt: new Date(0).toISOString() })
  );
});

describe('admin Drive filing settings', () => {
  it('blocks incomplete setups and lists every problem', async () => {
    const res = await patch({ driveTier: 'retainer' });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.problems).toEqual(["Paste the client's Shared Drive link"]);
    expect((await getClientBySlug('acme'))?.driveFiling).toBeUndefined();

    expect((await patch({ driveTier: 'small', designFilesLink: 'not a link', clientAssetsLink: ID })).status).toBe(400);
  });

  it('saves a retainer shared drive with no project folders, like Jason Cheny', async () => {
    const res = await patch({ driveTier: 'retainer', driveLink: '0AB-EM8BNnHFUUk9PVA' });
    expect(res.status).toBe(200);
    expect((await getClientBySlug('acme'))?.driveFiling).toEqual({
      driveTier: 'retainer',
      driveLink: '0AB-EM8BNnHFUUk9PVA',
    });
  });

  it('saves a retainer with only an asset library, like Sao House', async () => {
    const res = await patch({ driveTier: 'retainer', driveLink: ID, assetLibraryLink: ID, projectsActiveLink: '' });
    expect(res.status).toBe(200);
    expect((await getClientBySlug('acme'))?.driveFiling).toEqual({ driveTier: 'retainer', driveLink: ID, assetLibraryLink: ID });
  });

  it('saves only the links for the chosen tier, and clears with null', async () => {
    process.env.DESIGN_DRIVE_ID = '0ADesignDrive00';
    const res = await patch({
      driveTier: 'small',
      designFilesLink: `https://drive.google.com/drive/folders/${ID}`,
      clientAssetsLink: ID,
      assetLibraryLink: ID,
    });
    expect(res.status).toBe(200);
    expect((await getClientBySlug('acme'))?.driveFiling).toEqual({
      driveTier: 'small',
      designFilesLink: `https://drive.google.com/drive/folders/${ID}`,
      clientAssetsLink: ID,
    });

    expect((await patch(null)).status).toBe(200);
    expect((await getClientBySlug('acme'))?.driveFiling).toBeUndefined();
  });

  it('requires an admin session', async () => {
    state.admin = false;
    expect((await patch({ driveTier: 'small' })).status).toBe(401);
  });
});

describe('fileSubmittedBrief', () => {
  const client = {
    slug: 'acme',
    displayName: 'Acme',
    driveFiling: { driveTier: 'small', designFilesLink: ID, clientAssetsLink: ID },
  } as ClientRecord;

  it('creates the folder once, links it on Asana, and records it for the studio', async () => {
    state.folder.mockResolvedValue(filed);
    const draft = confirmedDraft();
    await fileSubmittedBrief(client, draft);
    await fileSubmittedBrief(client, draft);

    expect(state.folder).toHaveBeenCalledTimes(1);
    const [input] = state.folder.mock.calls[0];
    expect(input.brief.id).toBe('task1');
    expect(input.brief.text).toMatch(/Request reference: request_1/);
    expect(input.referenceFiles.map((f: { name: string }) => f.name)).toEqual(['logo.png', 'logo (2).png']);
    expect(input.referenceFiles[0].mimeType).toBe('image/png');
    expect(input.links[0]).toEqual({ label: 'Asana', url: 'https://app.asana.com/0/0/task1' });

    expect(state.notes).toHaveBeenCalledWith('task1', `Drive folder: ${filed.folderUrl}`);
    expect(state.finalLink).toHaveBeenCalledWith('task1', filed.folderUrl);
    expect(state.comment).not.toHaveBeenCalled();
    expect(await getBriefFolders(['task1', 'other'])).toEqual({ task1: filed.folderUrl });
  });

  it('flags triage folders on the Asana task', async () => {
    state.folder.mockResolvedValue({ ...filed, needsReview: true });
    await fileSubmittedBrief(client, confirmedDraft());
    expect(state.comment).toHaveBeenCalledWith('task1', 'Filed to _TRIAGE, please check and move');
  });

  it('reports failures on Asana without throwing, and a later retry can still file it', async () => {
    state.folder.mockRejectedValueOnce(new Error('Registry entry "acme" is incomplete'));
    await expect(fileSubmittedBrief(client, confirmedDraft())).resolves.toBeUndefined();
    expect(state.comment).toHaveBeenCalledWith('task1', expect.stringMatching(/^Drive folder failed: Registry entry/));
    expect(await getBriefFolders(['task1'])).toEqual({});

    state.folder.mockResolvedValue(filed);
    await fileSubmittedBrief(client, confirmedDraft());
    expect(await getBriefFolders(['task1'])).toEqual({ task1: filed.folderUrl });
  });

  it('writes an existing folder into Link Final without creating another', async () => {
    state.rows.set('client-brief-folder:task9', JSON.stringify({ ...filed, taskGid: 'task9', folderName: 'Already' }));
    await expect(generateTaskFolder(client, 'task9')).resolves.toEqual({
      folderUrl: filed.folderUrl,
      folderName: 'Already',
    });
    expect(state.folder).not.toHaveBeenCalled();
    expect(state.finalLink).toHaveBeenCalledWith('task9', filed.folderUrl);
  });

  it('refuses to generate a folder when Drive filing is not set up', async () => {
    await expect(generateTaskFolder({ ...client, driveFiling: undefined }, 'task1')).rejects.toThrow(/not set up/);
    expect(state.folder).not.toHaveBeenCalled();
  });

  it('does nothing for clients without a tier or briefs not yet in Asana', async () => {
    await fileSubmittedBrief({ ...client, driveFiling: undefined }, confirmedDraft());
    const pending = confirmedDraft();
    pending.sync.status = 'pending';
    await fileSubmittedBrief(client, pending);
    expect(state.folder).not.toHaveBeenCalled();
  });
});
