import { expect, it } from 'vitest';
import {
  assertUploadRequest,
  MAX_UPLOAD_BYTES,
  datedFolderName,
  formatUploadDuration,
  planFolderUploads,
  requestResumableSession,
  uniqueDatedFolderName,
  uniqueUploadPaths,
  uploadByteRanges,
  UPLOAD_CHUNK_BYTES,
  UploadRejected,
  uploadFileName,
  uploadTimeLeft,
} from './client-drive-upload';

it('keeps a readable file name and drops path pieces', () => {
  expect(uploadFileName('Interview A cam.mov')).toBe('Interview A cam.mov');
  expect(uploadFileName('C:\\drops\\footage.mp4')).toBe('footage.mp4');
  expect(uploadFileName('../secret')).toBe('secret');
  expect(uploadFileName('   ')).toBeNull();
  expect(uploadFileName('.')).toBeNull();
});

it('rejects empty files and files over 100 GB', () => {
  expect(assertUploadRequest({ name: 'cut.mov', mimeType: 'video/quicktime', size: 12 }).mimeType).toBe('video/quicktime');
  expect(assertUploadRequest({ name: 'notes', mimeType: '', size: 4 }).mimeType).toBe('application/octet-stream');
  expect(assertUploadRequest({ name: 'reel.MOV', mimeType: '', size: 4 }).mimeType).toBe('video/quicktime');
  expect(assertUploadRequest({ name: 'reel.mov', mimeType: 'video/quicktime', size: MAX_UPLOAD_BYTES }).name).toBe('reel.mov');
  expect(() => assertUploadRequest({ name: 'empty.mov', mimeType: 'video/quicktime', size: 0 })).toThrow(UploadRejected);
  expect(() => assertUploadRequest({ name: 'huge.mov', mimeType: 'video/quicktime', size: MAX_UPLOAD_BYTES + 1 })).toThrow(
    /100 GB/
  );
});

it('plans a folder tree and dates the uploaded folder', () => {
  const plans = planFolderUploads([
    'Shoot/a.mov',
    'Shoot/b-roll/cam.mp4',
    'Shoot/.DS_Store',
    'notes.txt',
  ]);
  expect(plans).toEqual([
    {
      root: 'Shoot',
      directories: ['b-roll'],
      files: [
        { relativePath: 'Shoot/a.mov', name: 'a.mov', directory: '' },
        { relativePath: 'Shoot/b-roll/cam.mp4', name: 'cam.mp4', directory: 'b-roll' },
      ],
    },
    {
      root: 'Footage',
      directories: [],
      files: [{ relativePath: 'notes.txt', name: 'notes.txt', directory: '' }],
    },
  ]);
  const stamp = datedFolderName('Shoot', new Date('2026-12-01T18:00:00Z'), 'America/Denver');
  expect(stamp).toBe('Shoot 2026/12/01');
  expect(datedFolderName('  ', new Date('2026-12-01T18:00:00Z'), 'America/Denver')).toBe('2026/12/01');
  expect(uniqueDatedFolderName(stamp, ['Shoot 2026/12/01'])).toBe('Shoot 2026/12/01 2');
  expect(formatUploadDuration(75_000)).toBe('1m 15s');
  expect(uploadTimeLeft(10_000, 25, 100)).toBe('30s');
  expect(uniqueUploadPaths(['clip.mov', 'clip.mov', 'Clip.MOV'])).toEqual(['clip.mov', 'clip 2.mov', 'Clip 3.MOV']);
  expect(uploadByteRanges(UPLOAD_CHUNK_BYTES + 10)).toEqual([
    { start: 0, end: UPLOAD_CHUNK_BYTES - 1 },
    { start: UPLOAD_CHUNK_BYTES, end: UPLOAD_CHUNK_BYTES + 9 },
  ]);
});

it('returns the Drive upload URL for the connected folder', async () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const uploadUrl = await requestResumableSession(
    {
      name: 'footage.mp4',
      mimeType: 'video/mp4',
      size: 50,
      folderId: 'folder123',
      origin: 'https://anim8.studio',
      token: 'token',
    },
    (async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(null, { status: 200, headers: { location: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=abc' } });
    }) as typeof fetch
  );
  expect(uploadUrl).toContain('upload_id=abc');
  expect(calls[0]?.url).toContain('uploadType=resumable');
  const body = JSON.parse(String(calls[0]?.init?.body));
  expect(body).toEqual({ name: 'footage.mp4', parents: ['folder123'] });
  const headers = calls[0]?.init?.headers as Record<string, string>;
  expect(headers.Origin).toBe('https://anim8.studio');
  expect(headers['X-Upload-Content-Type']).toBe('video/mp4');
});
