import 'server-only';
import { addBriefReferenceComment, appendTaskNotes, getTaskFolderSource, setTaskFinalLink } from './asana';
import { getClientBySlug, type ClientRecord } from './client-registry';
import { clientPortalUrl } from './client-portal-url';
import { formatConversationalBriefForAsana } from './conversational-brief-submit';
import type { ConversationDraft } from './conversational-brief-store';
import {
  createBriefFolder,
  GoogleDriveOps,
  makeClaudeClassifier,
  registryFromLookup,
  type ClientDriveSettings,
} from './drive';
import { getKv } from './kv';

/** Studio-only record of the Drive folder made for one Asana request task. */
export type BriefFolderRecord = {
  taskGid: string;
  clientSlug: string;
  folderId: string;
  folderUrl: string;
  folderName: string;
  needsReview: boolean;
  createdAt: string;
};

// Keyed by Asana task gid (globally unique) so records survive client slug renames
// and outlive the 180-day brief drafts.
const FOLDER_PREFIX = 'client-brief-folder:';
const LOCK_PREFIX = 'client-brief-folder-lock:';
const LOCK_SECONDS = 5 * 60;

export function toDriveSettings(client: ClientRecord): ClientDriveSettings {
  const filing = client.driveFiling;
  return {
    slug: client.slug,
    displayName: client.displayName,
    tier: filing?.driveTier ?? null,
    driveLink: filing?.driveLink ?? null,
    designFilesLink: filing?.designFilesLink ?? null,
    clientAssetsLink: filing?.clientAssetsLink ?? null,
    assetLibraryLink: filing?.assetLibraryLink ?? null,
    projectsActiveLink: filing?.projectsActiveLink ?? null,
  };
}

const registry = registryFromLookup(async (slug) => {
  const client = await getClientBySlug(slug);
  return client ? toDriveSettings(client) : null;
});

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  txt: 'text/plain',
  zip: 'application/zip',
  psd: 'image/vnd.adobe.photoshop',
  ai: 'application/postscript',
};

function mimeTypeFor(name: string): string | undefined {
  return MIME_BY_EXTENSION[name.split('.').pop()?.toLowerCase() ?? ''];
}

/** Drive filing skips names that already exist, so give repeated upload names a suffix. */
function referenceFilesFor(draft: ConversationDraft) {
  const used = new Set<string>();
  return draft.brief.attachments.map((attachment) => {
    let name = attachment.name;
    for (let copy = 2; used.has(name.toLowerCase()); copy += 1) {
      const dot = attachment.name.lastIndexOf('.');
      name = dot > 0
        ? `${attachment.name.slice(0, dot)} (${copy})${attachment.name.slice(dot)}`
        : `${attachment.name} (${copy})`;
    }
    used.add(name.toLowerCase());
    return { name, url: attachment.url, mimeType: mimeTypeFor(attachment.name) };
  });
}

export async function getBriefFolders(taskGids: string[]): Promise<Record<string, string>> {
  const gids = [...new Set(taskGids)].filter(Boolean);
  if (gids.length === 0) return {};
  const records = await getKv().mget<(BriefFolderRecord | null)[]>(
    ...gids.map((gid) => FOLDER_PREFIX + gid)
  );
  const result: Record<string, string> = {};
  records.forEach((record, index) => {
    if (record?.folderUrl) result[gids[index]] = record.folderUrl;
  });
  return result;
}

/**
 * Builds the client's Drive folder for a request that has reached Asana, then links it
 * back on the task. Never throws: the client's submission has already succeeded.
 */
export async function fileSubmittedBrief(client: ClientRecord, draft: ConversationDraft): Promise<void> {
  const taskGid = draft.sync.parentTaskGid;
  if (!client.driveFiling || !taskGid || draft.sync.status !== 'confirmed') return;

  const kv = getKv();
  try {
    if (await kv.get(FOLDER_PREFIX + taskGid)) return;
    if (!(await kv.set(LOCK_PREFIX + taskGid, 1, { nx: true, ex: LOCK_SECONDS }))) return;
  } catch (error) {
    console.error(`Drive folder skipped for task ${taskGid}: KV unavailable`, error);
    return;
  }

  try {
    let folder: Awaited<ReturnType<typeof createBriefFolder>>;
    try {
      folder = await createBriefFolder(
        {
          clientSlug: client.slug,
          brief: {
            id: taskGid,
            title: draft.brief.title.value?.trim() || 'Creative request',
            text: formatConversationalBriefForAsana({
              brief: draft.brief,
              requestReference: draft.sync.submissionId ?? draft.id,
              engagement: client.engagement ?? 'new',
            }),
          },
          referenceFiles: referenceFilesFor(draft),
          links: [
            ...(draft.sync.permalinkUrl ? [{ label: 'Asana', url: draft.sync.permalinkUrl }] : []),
            { label: 'Portal', url: clientPortalUrl(client.slug) },
          ],
        },
        { ops: new GoogleDriveOps(), registry, classify: makeClaudeClassifier() }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Drive folder failed for task ${taskGid}: ${message}`);
      try {
        await addBriefReferenceComment(taskGid, `Drive folder failed: ${message.slice(0, 500)}`);
      } catch (commentError) {
        console.error('Could not report Drive folder failure to Asana', commentError);
      }
      return;
    }

    const record: BriefFolderRecord = {
      taskGid,
      clientSlug: client.slug,
      folderId: folder.folderId,
      folderUrl: folder.folderUrl,
      folderName: folder.folderName,
      needsReview: folder.needsReview,
      createdAt: new Date().toISOString(),
    };
    await kv.set(FOLDER_PREFIX + taskGid, record);

    try {
      await appendTaskNotes(taskGid, `Drive folder: ${folder.folderUrl}`);
      await setTaskFinalLink(taskGid, folder.folderUrl);
      if (folder.needsReview) {
        await addBriefReferenceComment(taskGid, 'Filed to _TRIAGE, please check and move');
      }
    } catch (error) {
      console.error(`Drive folder ${folder.folderId} created, but linking it on Asana task ${taskGid} failed`, error);
    }
  } catch (error) {
    console.error(`Drive folder bookkeeping failed for task ${taskGid}`, error);
  } finally {
    await kv.del(LOCK_PREFIX + taskGid).catch(() => undefined);
  }
}

/**
 * Creates the Drive folder for an existing portal task and writes the URL into
 * Asana's Link Final column. Reuses a folder that was already filed for this task.
 */
export async function generateTaskFolder(
  client: ClientRecord,
  taskGid: string
): Promise<{ folderUrl: string; folderName: string }> {
  if (!client.driveFiling) {
    throw new Error('Drive filing is not set up for this client.');
  }

  const kv = getKv();
  const existing = await kv.get<BriefFolderRecord | null>(FOLDER_PREFIX + taskGid);
  if (existing?.folderUrl) {
    await setTaskFinalLink(taskGid, existing.folderUrl);
    return { folderUrl: existing.folderUrl, folderName: existing.folderName };
  }

  if (!(await kv.set(LOCK_PREFIX + taskGid, 1, { nx: true, ex: LOCK_SECONDS }))) {
    throw new Error('A folder is already being generated for this project.');
  }

  try {
    const source = await getTaskFolderSource(taskGid);
    const folder = await createBriefFolder(
      {
        clientSlug: client.slug,
        brief: { id: taskGid, title: source.name, text: source.notes || source.name },
        links: [
          ...(source.permalinkUrl ? [{ label: 'Asana', url: source.permalinkUrl }] : []),
          { label: 'Portal', url: clientPortalUrl(client.slug) },
        ],
      },
      { ops: new GoogleDriveOps(), registry, classify: makeClaudeClassifier() }
    );
    const record: BriefFolderRecord = {
      taskGid,
      clientSlug: client.slug,
      folderId: folder.folderId,
      folderUrl: folder.folderUrl,
      folderName: folder.folderName,
      needsReview: folder.needsReview,
      createdAt: new Date().toISOString(),
    };
    await kv.set(FOLDER_PREFIX + taskGid, record);
    await appendTaskNotes(taskGid, `Drive folder: ${folder.folderUrl}`);
    await setTaskFinalLink(taskGid, folder.folderUrl);
    if (folder.needsReview) {
      await addBriefReferenceComment(taskGid, 'Filed to _TRIAGE, please check and move');
    }
    return { folderUrl: folder.folderUrl, folderName: folder.folderName };
  } finally {
    await kv.del(LOCK_PREFIX + taskGid).catch(() => undefined);
  }
}
