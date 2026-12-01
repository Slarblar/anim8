/** Footage and other client files. The bytes go browser → Drive, not through this server. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024 * 1024;
export const MAX_UPLOAD_BATCH = 20;

export class UploadRejected extends Error {}

export function uploadFileName(raw: string): string | null {
  const base = raw.split(/[/\\]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  return cleaned;
}

export function uploadMimeType(raw: string): string {
  const mime = raw.trim().toLowerCase();
  return /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : 'application/octet-stream';
}

export function assertUploadRequest(input: {
  name?: unknown;
  mimeType?: unknown;
  size?: unknown;
}): { name: string; mimeType: string; size: number } {
  const name = typeof input.name === 'string' ? uploadFileName(input.name) : null;
  if (!name) throw new UploadRejected('Choose a file with a name.');
  const size = typeof input.size === 'number' ? input.size : Number.NaN;
  if (!Number.isFinite(size) || size <= 0) throw new UploadRejected('That file is empty.');
  if (size > MAX_UPLOAD_BYTES) throw new UploadRejected('Files need to be 20 GB or smaller.');
  const mimeType = uploadMimeType(typeof input.mimeType === 'string' ? input.mimeType : '');
  return { name, mimeType, size };
}

/** Starts a Drive resumable upload. The returned URL accepts the file bytes from the browser. */
export async function requestResumableSession(
  input: {
    name: string;
    mimeType: string;
    size: number;
    folderId: string;
    origin: string;
    token: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const res = await fetchImpl(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': input.mimeType,
        'X-Upload-Content-Length': String(input.size),
        Origin: input.origin,
      },
      body: JSON.stringify({ name: input.name, parents: [input.folderId] }),
    }
  );
  if (!res.ok) throw new Error('Could not start the upload.');
  const location = res.headers.get('location');
  if (!location || !location.startsWith('https://')) throw new Error('Could not start the upload.');
  return location;
}
