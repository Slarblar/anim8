'use client';

import { useEffect, useRef, useState } from 'react';
import { FiFolder, FiUpload } from 'react-icons/fi';
import {
  MAX_UPLOAD_BATCH,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_SIZE_MESSAGE,
  formatUploadDuration,
  planFolderUploads,
  uploadTimeLeft,
  type PlannedUpload,
} from '@/lib/client-drive-upload';

type LocalFile = { file: File; relativePath: string };

type Screen = {
  folderName: string;
  startedAt: number;
  loaded: number;
  total: number;
  fileIndex: number;
  fileCount: number;
  error?: string;
  cancelled?: boolean;
};

function withRelativePath(file: File, relativePath: string): LocalFile {
  return { file, relativePath };
}

function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const read = () => {
      reader.readEntries((batch) => {
        if (!batch.length) resolve(all);
        else {
          all.push(...batch);
          read();
        }
      }, reject);
    };
    read();
  });
}

async function filesFromEntry(entry: FileSystemEntry, prefix: string): Promise<LocalFile[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    return [withRelativePath(file, `${prefix}${file.name}`)];
  }
  if (!entry.isDirectory) return [];
  const children = await readEntries((entry as FileSystemDirectoryEntry).createReader());
  const nested: LocalFile[] = [];
  for (const child of children) nested.push(...(await filesFromEntry(child, `${prefix}${entry.name}/`)));
  return nested;
}

async function filesFromDrop(transfer: DataTransfer): Promise<LocalFile[]> {
  const entries = [...transfer.items]
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));
  if (!entries.length) {
    return [...transfer.files].map((file) => withRelativePath(file, file.webkitRelativePath || file.name));
  }
  const files: LocalFile[] = [];
  for (const entry of entries) files.push(...(await filesFromEntry(entry, '')));
  return files;
}

function abortError() {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function isAbortError(err: unknown) {
  return err instanceof DOMException && err.name === 'AbortError';
}

function putFile(
  url: string,
  file: File,
  mimeType: string,
  signal: AbortSignal,
  onProgress: (loaded: number) => void
) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve();
    };
    const onAbort = () => {
      xhr.abort();
      finish(abortError());
    };
    signal.addEventListener('abort', onAbort);
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.upload.onprogress = (event) => {
      if (!signal.aborted && event.lengthComputable) onProgress(event.loaded);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) finish();
      else finish(new Error('Could not upload that file.'));
    };
    xhr.onerror = () => finish(signal.aborted ? abortError() : new Error('Could not upload that file.'));
    xhr.onabort = () => finish(abortError());
    xhr.send(file);
  });
}

export function ClientFolderUpload({
  slug,
  folderUrl,
  sharedDrive = false,
}: {
  slug: string;
  folderUrl: string;
  sharedDrive?: boolean;
}) {
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0);
  const activeRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState<string[]>([]);

  useEffect(() => {
    const input = folderRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  const ticking = Boolean(screen && !screen.error && !screen.cancelled);

  function patchScreen(run: number, patch: (current: Screen) => Screen) {
    setScreen((current) => (current && runRef.current === run ? patch(current) : current));
  }

  function cancelUpload() {
    abortRef.current?.abort();
    setScreen((current) =>
      current && !current.error && !current.cancelled ? { ...current, cancelled: true } : current
    );
  }
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  async function uploadPlan(
    plan: PlannedUpload,
    files: LocalFile[],
    fileOffset: number,
    run: number,
    signal: AbortSignal
  ) {
    const byPath = new Map(files.map((item) => [item.relativePath, item.file]));
    const chosen = plan.files.flatMap((item) => {
      const file = byPath.get(item.relativePath);
      return file ? [{ ...item, file }] : [];
    });
    const prepare = await fetch(`/api/clients/${slug}/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'prepare', folderName: plan.root, directories: plan.directories }),
      signal,
    });
    const prepared = (await prepare.json()) as { batchId?: string; folderName?: string; error?: string };
    if (signal.aborted) throw abortError();
    if (!prepare.ok || !prepared.batchId || !prepared.folderName) {
      throw new Error(prepared.error || 'Could not start the upload.');
    }
    patchScreen(run, (current) => ({ ...current, folderName: prepared.folderName! }));

    for (let index = 0; index < chosen.length; index += 1) {
      if (signal.aborted) throw abortError();
      const item = chosen[index]!;
      patchScreen(run, (current) => ({ ...current, fileIndex: fileOffset + index + 1 }));
      const mimeType = item.file.type || 'application/octet-stream';
      const res = await fetch(`/api/clients/${slug}/uploads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: item.name,
          mimeType,
          size: item.file.size,
          batchId: prepared.batchId,
          directory: item.directory,
        }),
        signal,
      });
      const data = (await res.json()) as { uploadUrl?: string; mimeType?: string; error?: string };
      if (signal.aborted) throw abortError();
      if (!res.ok || !data.uploadUrl) throw new Error(data.error || 'Could not start the upload.');
      let sent = 0;
      await putFile(data.uploadUrl, item.file, data.mimeType || mimeType, signal, (loaded) => {
        const delta = loaded - sent;
        sent = loaded;
        if (delta <= 0) return;
        patchScreen(run, (current) => ({ ...current, loaded: current.loaded + delta }));
      });
      const remainder = item.file.size - sent;
      if (remainder > 0) {
        patchScreen(run, (current) => ({ ...current, loaded: current.loaded + remainder }));
      }
    }
    return prepared.folderName;
  }

  async function start(incoming: LocalFile[]) {
    if (activeRef.current || (screen && !screen.error && !screen.cancelled)) return;
    activeRef.current = true;
    const run = runRef.current + 1;
    runRef.current = run;
    const files = incoming.filter((item) => item.file.size > 0 && item.file.size <= MAX_UPLOAD_BYTES);
    const oversized = incoming.find((item) => item.file.size > MAX_UPLOAD_BYTES);
    if (oversized) {
      setScreen({
        folderName: oversized.file.name,
        startedAt: Date.now(),
        loaded: 0,
        total: oversized.file.size,
        fileIndex: 0,
        fileCount: 0,
        error: MAX_UPLOAD_SIZE_MESSAGE,
      });
      activeRef.current = false;
      return;
    }
    const plans = planFolderUploads(files.map((item) => item.relativePath));
    const count = plans.reduce((sum, plan) => sum + plan.files.length, 0);
    if (!count) {
      setScreen({
        folderName: 'Upload',
        startedAt: Date.now(),
        loaded: 0,
        total: 0,
        fileIndex: 0,
        fileCount: 0,
        error: 'Nothing there to upload.',
      });
      activeRef.current = false;
      return;
    }
    if (count > MAX_UPLOAD_BATCH) {
      setScreen({
        folderName: plans[0]?.root ?? 'Folder',
        startedAt: Date.now(),
        loaded: 0,
        total: 0,
        fileIndex: 0,
        fileCount: count,
        error: `Choose ${MAX_UPLOAD_BATCH} files or fewer.`,
      });
      activeRef.current = false;
      return;
    }

    const sizeByPath = new Map(files.map((item) => [item.relativePath, item.file.size]));
    const total = plans.reduce(
      (sum, plan) => sum + plan.files.reduce((inner, item) => inner + (sizeByPath.get(item.relativePath) ?? 0), 0),
      0
    );
    setFinished([]);
    setScreen({
      folderName: plans[0]?.root ?? 'Footage',
      startedAt: Date.now(),
      loaded: 0,
      total,
      fileIndex: 0,
      fileCount: count,
    });
    setNow(Date.now());

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const names: string[] = [];
      let fileOffset = 0;
      for (const plan of plans) {
        if (controller.signal.aborted) throw abortError();
        names.push(await uploadPlan(plan, files, fileOffset, run, controller.signal));
        fileOffset += plan.files.length;
      }
      if (runRef.current !== run || controller.signal.aborted) return;
      setFinished(names);
      setScreen(null);
    } catch (err) {
      if (runRef.current !== run) return;
      if (controller.signal.aborted || isAbortError(err)) {
        setScreen((current) => (current ? { ...current, cancelled: true } : current));
        return;
      }
      setScreen((current) =>
        current
          ? { ...current, error: err instanceof Error ? err.message : 'Could not upload those files.' }
          : current
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (runRef.current === run) activeRef.current = false;
    }
  }

  const elapsed = screen ? formatUploadDuration(now - screen.startedAt) : '';
  const remaining = ticking ? uploadTimeLeft(now - screen!.startedAt, screen!.loaded, screen!.total) : null;
  const percent = screen && screen.total > 0 ? Math.min(100, Math.round((screen.loaded / screen.total) * 100)) : 0;

  return (
    <div
      className="room-upload"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void filesFromDrop(event.dataTransfer).then((files) => start(files));
      }}
    >
      <p>
        {sharedDrive
          ? 'Upload files or a folder. They land in your shared drive with today’s date.'
          : 'Upload files or a folder. They land in your folder with today’s date.'}
      </p>
      <div className="room-upload-actions">
        <button
          type="button"
          className="room-upload-btn"
          disabled={ticking}
          onClick={() => filesRef.current?.click()}
        >
          <FiUpload aria-hidden />
          Upload files
        </button>
        <button
          type="button"
          className="room-upload-btn room-upload-btn-folder"
          disabled={ticking}
          onClick={() => folderRef.current?.click()}
        >
          <FiFolder aria-hidden />
          Upload folder
        </button>
        <a href={folderUrl} target="_blank" rel="noopener noreferrer">
          {sharedDrive ? 'Open shared drive' : 'Open folder'}
        </a>
      </div>
      <input
        ref={filesRef}
        className="sr-only"
        type="file"
        multiple
        aria-label="Upload files"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []).map((file) =>
            withRelativePath(file, file.name)
          );
          event.target.value = '';
          void start(picked);
        }}
      />
      <input
        ref={folderRef}
        className="sr-only"
        type="file"
        multiple
        aria-label="Upload a folder"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []).map((file) =>
            withRelativePath(file, file.webkitRelativePath || file.name)
          );
          event.target.value = '';
          void start(picked);
        }}
      />
      {finished.length > 0 ? (
        <ul className="room-upload-list" aria-live="polite">
          {finished.map((name) => (
            <li key={name} data-state="done">
              <span>{name}</span>
              <span>Uploaded</span>
            </li>
          ))}
        </ul>
      ) : null}
      {screen ? (
        <div className="room-upload-veil" role="status" aria-live="polite">
          <p className="room-upload-kicker">
            {screen.cancelled ? 'Upload cancelled' : screen.error ? 'Upload stopped' : 'Uploading'}
          </p>
          <p className="room-upload-title">{screen.folderName}</p>
          {screen.cancelled || screen.error ? (
            <>
              <p className="room-upload-time">
                {screen.cancelled ? 'Files already sent stay in the folder.' : screen.error}
              </p>
              <button type="button" className="room-upload-btn" onClick={() => setScreen(null)}>
                Close
              </button>
            </>
          ) : (
            <>
              <div className="portal-progress-track room-upload-track">
                <div className="portal-progress-fill" style={{ width: `${percent}%` }} />
              </div>
              <p className="room-upload-time">
                {elapsed} elapsed
                {remaining ? ` · about ${remaining} left` : ''}
              </p>
              <p className="room-upload-count">
                {screen.fileIndex} of {screen.fileCount} {screen.fileCount === 1 ? 'file' : 'files'}
              </p>
              <button type="button" className="room-upload-btn room-upload-btn-folder" onClick={cancelUpload}>
                Cancel
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
