import { NextRequest, NextResponse } from 'next/server';
import {
  UploadRejected,
  assertUploadRequest,
  requestResumableSession,
} from '@/lib/client-drive-upload';
import { clientUploadTarget } from '@/lib/client-upload-target';
import { FOLDER_MIME, driveAccessToken, driveFromEnv } from '@/lib/drive/ops';
import { getClientBySlug, getClientPortalRedirect } from '@/lib/client-registry';

const recentStarts = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_STARTS = 40;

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
  try {
    if (sharedDrive) {
      await drive.drives.get({ driveId: parentId });
      return;
    }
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

  let body: { name?: unknown; mimeType?: unknown; size?: unknown };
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
    const file = assertUploadRequest(body);
    await assertWritableTarget(target.parentId, target.sharedDrive);
    const uploadUrl = await requestResumableSession({
      ...file,
      folderId: target.parentId,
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
