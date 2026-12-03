/** Footage and other client files. The bytes go browser → Drive, not through this server. */
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024 * 1024;
export const MAX_UPLOAD_SIZE_MESSAGE = 'Files need to be 100 GB or smaller.';
export const MAX_UPLOAD_BATCH = 500;

const IGNORED_UPLOAD_NAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

export class UploadRejected extends Error {}

export function uploadFileName(raw: string): string | null {
  const base = raw.split(/[/\\]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  return cleaned;
}

export function isIgnoredUploadName(name: string): boolean {
  return IGNORED_UPLOAD_NAMES.has(name.trim().toLowerCase());
}

/** Folder titles keep spaces. Slashes are not part of a name. */
export function uploadFolderLabel(raw: string): string | null {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  return cleaned;
}

/** Calendar day the studio will see on the folder, yyyy/mm/dd. */
export function uploadDateStamp(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const stamp = `${get('year')}/${get('month')}/${get('day')}`;
  return /^\d{4}\/\d{2}\/\d{2}$/.test(stamp) ? stamp : 'undated';
}

/** A chosen name keeps the date at the end. A blank name is just that date. */
export function datedFolderName(folderName: string, date: Date, timeZone: string): string {
  const stamp = uploadDateStamp(date, timeZone);
  const label = uploadFolderLabel(folderName);
  return label ? `${label} ${stamp}` : stamp;
}

export function uniqueDatedFolderName(base: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((name) => name.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let copy = 2; copy <= 50; copy += 1) {
    const candidate = `${base} ${copy}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  throw new UploadRejected('A folder with that name already exists.');
}

export function normalizeUploadDirectory(raw: string): string | null {
  if (!raw.trim()) return '';
  const parts = raw.split(/[/\\]/).filter(Boolean);
  if (!parts.length || parts.some((part) => part === '.' || part === '..')) return null;
  const labels = parts.map((part) => uploadFolderLabel(part));
  if (labels.some((label) => !label)) return null;
  return labels.join('/');
}

export type PlannedUploadFile = { relativePath: string; name: string; directory: string };

export type PlannedUpload = { root: string; files: PlannedUploadFile[]; directories: string[] };

/** Groups a dropped folder (or loose files) into one dated Drive folder plus its subfolders. */
export function planFolderUploads(paths: string[]): PlannedUpload[] {
  const groups = new Map<string, PlannedUploadFile[]>();
  for (const raw of paths) {
    const parts = raw.split(/[/\\]/).filter((part) => part && part !== '.' && part !== '..');
    if (!parts.length) continue;
    const name = uploadFileName(parts[parts.length - 1] ?? '');
    if (!name || isIgnoredUploadName(name)) continue;
    if (parts.length === 1) {
      const loose = groups.get('') ?? [];
      loose.push({ relativePath: name, name, directory: '' });
      groups.set('', loose);
      continue;
    }
    const root = uploadFolderLabel(parts[0] ?? '') ?? 'Footage';
    const directoryParts = parts.slice(1, -1).map((part) => uploadFolderLabel(part));
    if (directoryParts.some((part) => !part)) continue;
    const directory = directoryParts.join('/');
    const list = groups.get(root) ?? [];
    list.push({ relativePath: [root, ...directoryParts, name].join('/'), name, directory });
    groups.set(root, list);
  }

  return [...groups.entries()].map(([root, files]) => {
    const directories = [...new Set(files.map((file) => file.directory).filter(Boolean))].sort(
      (a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b)
    );
    return { root: root || 'Footage', files, directories };
  });
}

export function formatUploadDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

export function uploadTimeLeft(elapsedMs: number, loaded: number, total: number): string | null {
  if (loaded <= 0 || total <= loaded || elapsedMs < 2000) return null;
  const remaining = elapsedMs * ((total - loaded) / loaded);
  return formatUploadDuration(remaining);
}

const MIME_BY_EXTENSION: Record<string, string> = {
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  hevc: 'video/quicktime',
  webm: 'video/webm',
  heic: 'image/heic',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/** Phones often leave the type blank. The extension still tells Drive it is video. */
export function uploadMimeType(raw: string, fileName = ''): string {
  const mime = raw.trim().toLowerCase();
  if (/^[\w.+-]+\/[\w.+-]+$/.test(mime) && mime !== 'application/octet-stream') return mime;
  const ext = fileName.split(/[/\\]/).pop()?.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';
}

/** 8 MB slices. Drive only resumes on multiples of 256 KB, and a phone can keep one slice in memory. */
export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

/** Inclusive byte ranges. One range means the file can go in a single request. */
export function uploadByteRanges(size: number, chunkBytes = UPLOAD_CHUNK_BYTES): Array<{ start: number; end: number }> {
  if (!Number.isFinite(size) || size <= 0) return [];
  const chunk = Math.max(256 * 1024, chunkBytes);
  const ranges: Array<{ start: number; end: number }> = [];
  for (let start = 0; start < size; start += chunk) {
    ranges.push({ start, end: Math.min(size, start + chunk) - 1 });
  }
  return ranges;
}

/**
 * iPhone camera-roll picks often reuse a name. Every file still uploads,
 * as "clip.mov" then "clip 2.mov".
 */
export function uniqueUploadPaths(paths: string[]): string[] {
  const used = new Set<string>();
  return paths.map((raw) => {
    const parts = raw.split(/[/\\]/);
    const file = parts.pop() ?? 'file';
    const prefix = parts.length ? `${parts.join('/')}/` : '';
    const name = uploadFileName(file) ?? 'file';
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let candidate = `${prefix}${name}`;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy += 1) {
      candidate = `${prefix}${stem} ${copy}${ext}`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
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
  if (size > MAX_UPLOAD_BYTES) throw new UploadRejected(MAX_UPLOAD_SIZE_MESSAGE);
  const mimeType = uploadMimeType(typeof input.mimeType === 'string' ? input.mimeType : '', name);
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
