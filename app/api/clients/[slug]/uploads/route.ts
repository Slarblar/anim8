import { NextRequest, NextResponse } from 'next/server';
import {
  UploadRejected,
  assertUploadRequest,
  datedFolderName,
  normalizeUploadDirectory,
  requestResumableSession,
  uniqueDatedFolderName,
  uploadFolderLabel,
} from '@/lib/client-drive-upload';
import { clientUploadTarget } from '@/lib/client-upload-target';
import { getClientBySlug, getClientPortalRedirect } from '@/lib/client-registry';
import { FOLDER_MIME, driveAccessToken, driveFromEnv, q } from '@/lib/drive/ops';
import { getKv } from '@/lib/kv';

const recentStarts = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_STARTS = 800;
const BATCH_SECONDS = 6 * 60 * 60;
const UPLOAD_TIME_ZONE = process.env.FOLDER_DATE_TIMEZONE || 'America/Denver';

type StoredBatch = { folders: Record<string, string> };

function allowStart(slug: string): boolean {
  const now = Date.now();
  const recent = (recentStarts.get(slug) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (recent.length >= MAX_STARTS) {
    recentStarts.set(slug, recent);
    return false;
  }
  recent.push(now);
  recentStarts.set(slug, recent);
  return true;
}

function googleStatus(err: unknown): number | null {
  const error = err as { code?: number; response?: { status?: number } };
  if (typeof error.code === 'number') return error.code;
  if (typeof error.response?.status === 'number') return error.response.status;
  return null;
}

async function assertWritableTarget(parentId: string, sharedDrive: boolean): Promise<void> {
  const drive = driveFromEnv();
  if (sharedDrive) {
    try {
      await drive.drives.get({ driveId: parentId });
      return;
    } catch (err) {
      // Retainer links are often a folder inside the shared drive, not the drive itself.
      if (googleStatus(err) !== 404) throw err;
    }
  }
  try {
    const file = await drive.files.get({
      fileId: parentId,
      fields: 'id,mimeType,trashed',
      supportsAllDrives: true,
    });
    if (file.data.trashed || file.data.mimeType !== FOLDER_MIME) {
      throw new UploadRejected('The connected folder is not available for uploads.');
    }
  } catch (err) {
    if (err instanceof UploadRejected) throw err;
    const status = googleStatus(err);
    if (status === 404 || status === 403) {
      throw new UploadRejected('Ask the studio to share the connected drive so files can be added.');
    }
    throw err;
  }
}

function batchKey(slug: string, batchId: string): string {
  return `client-upload-batch:${slug}:${batchId}`;
}

async function childFolderNames(parentId: string): Promise<string[]> {
  const listed = await driveFromEnv().files.list({
    q: `'${q(parentId)}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: 'files(name)',
    pageSize: 1000,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  return (listed.data.files ?? []).map((file) => file.name ?? '').filter(Boolean);
}

async function createChildFolder(parentId: string, name: string): Promise<string> {
  const created = await driveFromEnv().files.create({
    requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] },
    fields: 'id',
    supportsAllDrives: true,
  });
  if (!created.data.id) throw new Error('Could not create the upload folder.');
  return created.data.id;
}

function requestOrigin(req: NextRequest): string {
  const header = req.headers.get('origin');
  if (!header) return new URL(req.url).origin;
  const url = new URL(header);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new UploadRejected('Could not start the upload.');
  }
  return url.origin;
}

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const client = await getClientBySlug(params.slug);
  if (!client) {
    const redirectSlug = await getClientPortalRedirect(params.slug);
    if (redirectSlug) {
      return NextResponse.redirect(new URL(`/api/clients/${redirectSlug}/uploads`, req.url), 308);
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  if (!allowStart(client.slug)) {
    return NextResponse.json({ error: 'Too many uploads just now. Wait a few minutes and try again.' }, { status: 429 });
  }

  let body: {
    action?: unknown;
    folderName?: unknown;
    directories?: unknown;
    name?: unknown;
    mimeType?: unknown;
    size?: unknown;
    batchId?: unknown;
    directory?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const target = clientUploadTarget(client);
  if (!target) {
    return NextResponse.json({ error: 'A shared drive is not connected to this portal yet.' }, { status: 400 });
  }

  try {
    if (body.action === 'prepare') {
      await assertWritableTarget(target.parentId, target.sharedDrive);
      const label = uploadFolderLabel(typeof body.folderName === 'string' ? body.folderName : '') ?? '';
      const directories = Array.isArray(body.directories) ? body.directories : [];
      const normalized = directories.map((entry) => (typeof entry === 'string' ? normalizeUploadDirectory(entry) : null));
      if (normalized.some((entry) => entry == null) || normalized.length > 200) {
        throw new UploadRejected('That folder has a path we cannot use.');
      }
      const rootName = uniqueDatedFolderName(
        datedFolderName(label, new Date(), UPLOAD_TIME_ZONE),
        await childFolderNames(target.parentId)
      );
      const folders: Record<string, string> = { '': await createChildFolder(target.parentId, rootName) };
      const dirs = [...new Set(normalized.filter((entry): entry is string => Boolean(entry)))].sort(
        (a, b) => a.split('/').length - b.split('/').length
      );
      for (const dir of dirs) {
        let parent = folders['']!;
        let built = '';
        for (const part of dir.split('/')) {
          built = built ? `${built}/${part}` : part;
          if (!folders[built]) folders[built] = await createChildFolder(parent, part);
          parent = folders[built]!;
        }
      }
      const batchId = crypto.randomUUID();
      await getKv().set(batchKey(client.slug, batchId), { folders } satisfies StoredBatch, { ex: BATCH_SECONDS });
      return NextResponse.json({ batchId, folderName: rootName });
    }

    const batchId = typeof body.batchId === 'string' ? body.batchId : '';
    if (body.action === 'rename') {
      const label = uploadFolderLabel(typeof body.folderName === 'string' ? body.folderName : '');
      if (!batchId || !label) throw new UploadRejected('Add a folder name.');
      const stored = await getKv().get<StoredBatch>(batchKey(client.slug, batchId));
      const folderId = stored?.folders[''];
      if (!folderId) throw new UploadRejected('That upload expired. Choose the folder again.');
      const drive = driveFromEnv();
      const current = await drive.files.get({
        fileId: folderId,
        fields: 'id,name,parents',
        supportsAllDrives: true,
      });
      const parentId = current.data.parents?.[0] || target.parentId;
      const taken = (await childFolderNames(parentId)).filter((name) => name !== (current.data.name ?? ''));
      const rootName = uniqueDatedFolderName(datedFolderName(label, new Date(), UPLOAD_TIME_ZONE), taken);
      await drive.files.update({
        fileId: folderId,
        requestBody: { name: rootName },
        supportsAllDrives: true,
      });
      return NextResponse.json({ folderName: rootName });
    }

    const directory = typeof body.directory === 'string' ? normalizeUploadDirectory(body.directory) : '';
    if (!batchId || directory == null) throw new UploadRejected('Choose a folder to upload.');
    const stored = await getKv().get<StoredBatch>(batchKey(client.slug, batchId));
    const parentId = stored?.folders[directory];
    if (!parentId) throw new UploadRejected('That upload expired. Choose the folder again.');
    const file = assertUploadRequest(body);
    const uploadUrl = await requestResumableSession({
      ...file,
      folderId: parentId,
      origin: requestOrigin(req),
      token: await driveAccessToken(),
    });
    return NextResponse.json({ uploadUrl, name: file.name, mimeType: file.mimeType });
  } catch (err) {
    if (err instanceof UploadRejected) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error('Client folder upload failed to start', err);
    const missing = err instanceof Error && /GOOGLE_SA_KEY_B64|GOOGLE_IMPERSONATE_USER/.test(err.message);
    return NextResponse.json(
      { error: missing ? 'File uploads are not available right now.' : 'Could not start the upload. Try again.' },
      { status: missing ? 503 : 502 }
    );
  }
}
