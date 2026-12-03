'use client';

import { useEffect, useRef, useState } from 'react';
import { FiFolder, FiUpload } from 'react-icons/fi';
import {
  MAX_UPLOAD_BATCH,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_SIZE_MESSAGE,
  formatUploadDuration,
  planFolderUploads,
  UPLOAD_CHUNK_BYTES,
  uploadByteRanges,
  uploadDateStamp,
  uploadFolderLabel,
  uploadMimeType,
  uniqueUploadPaths,
  uploadTimeLeft,
  type PlannedUpload,
} from '@/lib/client-drive-upload';

const FOLDER_DATE_ZONE = 'America/Denver';

type LocalFile = { file: File; relativePath: string };

type Screen = {
  folderName: string;
  startedAt: number;
  loaded: number;
  total: number;
  fileIndex: number;
  fileCount: number;
  fileLabel?: string;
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

function formatUploadSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

function putBody(
  url: string,
  body: Blob,
  mimeType: string,
  signal: AbortSignal,
  onProgress: (loaded: number) => void,
  contentRange?: string
) {
  return new Promise<{ status: number; range: string | null }>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (error?: Error, result?: { status: number; range: string | null }) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve(result!);
    };
    const onAbort = () => {
      xhr.abort();
      finish(abortError());
    };
    signal.addEventListener('abort', onAbort);
    xhr.open('PUT', url);
    if (mimeType) xhr.setRequestHeader('Content-Type', mimeType);
    if (contentRange) xhr.setRequestHeader('Content-Range', contentRange);
    xhr.upload.onprogress = (event) => {
      if (!signal.aborted && event.lengthComputable) onProgress(event.loaded);
    };
    xhr.onload = () => {
      const status = xhr.status;
      if ((status >= 200 && status < 300) || status === 308) {
        finish(undefined, { status, range: xhr.getResponseHeader('Range') });
      } else finish(new Error('Could not upload that file.'));
    };
    xhr.onerror = () => finish(signal.aborted ? abortError() : new Error('Could not upload that file.'));
    xhr.onabort = () => finish(abortError());
    xhr.send(body);
  });
}

function resumeOffset(range: string | null, fallback: number): number {
  const match = range?.match(/(\d+)-(\d+)/);
  if (!match) return fallback;
  const end = Number(match[2]);
  return Number.isFinite(end) ? end + 1 : fallback;
}

function waitForRetry(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(abortError());
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function putFile(
  url: string,
  file: File,
  mimeType: string,
  signal: AbortSignal,
  onProgress: (loaded: number) => void
) {
  const ranges = uploadByteRanges(file.size);
  if (ranges.length <= 1) {
    return putBody(url, file, mimeType, signal, onProgress).then((result) => {
      if (result.status >= 200 && result.status < 300) {
        onProgress(file.size);
        return;
      }
      throw new Error('Could not upload that file.');
    });
  }

  let reported = 0;
  const report = (loaded: number) => {
    reported = Math.max(reported, loaded);
    onProgress(reported);
  };

  const sendFrom = async (offset: number) => {
    const end = Math.min(file.size, offset + UPLOAD_CHUNK_BYTES);
    const result = await putBody(
      url,
      file.slice(offset, end),
      mimeType,
      signal,
      (loaded) => report(offset + loaded),
      `bytes ${offset}-${end - 1}/${file.size}`
    );
    if (result.status >= 200 && result.status < 300) return file.size;
    if (result.status === 308) return end;
    throw new Error('Could not upload that file.');
  };

  return (async () => {
    let offset = 0;
    let retries = 0;
    while (offset < file.size) {
      if (signal.aborted) throw abortError();
      try {
        offset = await sendFrom(offset);
        retries = 0;
        report(offset);
      } catch (err) {
        if (signal.aborted || isAbortError(err)) throw err;
        retries += 1;
        if (retries >= 4) throw err instanceof Error ? err : new Error('Could not upload that file.');
        await waitForRetry(500 * retries, signal);
        try {
          const probe = await putBody(url, new Blob([]), '', signal, () => {}, `bytes */${file.size}`);
          if (probe.status >= 200 && probe.status < 300) {
            report(file.size);
            return;
          }
          offset = resumeOffset(probe.range, offset);
        } catch (probeError) {
          if (signal.aborted || isAbortError(probeError)) throw probeError;
        }
      }
    }
    report(file.size);
  })();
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
  const [finished, setFinished] = useState<Array<{ batchId: string; name: string }>>([]);
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [nameNote, setNameNote] = useState('');
  const [savingName, setSavingName] = useState('');
  const [ios, setIos] = useState(false);
  const [queued, setQueued] = useState<LocalFile[]>([]);

  useEffect(() => {
    const phone =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIos(phone);
    const folder = folderRef.current;
    if (folder) {
      folder.setAttribute('webkitdirectory', '');
      folder.setAttribute('directory', '');
    }
    if (phone) filesRef.current?.setAttribute('accept', 'video/*,image/*,.mov,.mp4,.m4v,.heic');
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

  useEffect(() => {
    if (!ticking || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = () => {
      void navigator.wakeLock
        .request('screen')
        .then((next) => {
          if (stopped) void next.release();
          else lock = next;
        })
        .catch(() => undefined);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [ticking]);

  function queueFiles(picked: LocalFile[]) {
    setQueued((current) => {
      const next = [...current, ...picked];
      const paths = uniqueUploadPaths(next.map((item) => item.relativePath));
      return next.map((item, index) => ({ file: item.file, relativePath: paths[index]! }));
    });
  }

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
    byPath.clear();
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
      patchScreen(run, (current) => ({
        ...current,
        fileIndex: fileOffset + index + 1,
        fileLabel: item.name,
      }));
      const mimeType = uploadMimeType(item.file.type, item.name);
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
      const slot = files.findIndex((entry) => entry.file === item.file);
      if (slot >= 0) files[slot] = { ...files[slot]!, file: new File([], item.name) };
      chosen[index] = { ...item, file: new File([], item.name) };
    }
    return { batchId: prepared.batchId, name: prepared.folderName };
  }

  async function start(incoming: LocalFile[], fromQueue = false) {
    if (activeRef.current || (screen && !screen.error && !screen.cancelled)) return;
    activeRef.current = true;
    const run = runRef.current + 1;
    runRef.current = run;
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
    const empty = incoming.find((item) => item.file.size <= 0);
    if (empty) {
      setScreen({
        folderName: empty.file.name || 'Video',
        startedAt: Date.now(),
        loaded: 0,
        total: 0,
        fileIndex: 0,
        fileCount: 0,
        error: 'Download that video in Photos first, then add it again.',
      });
      activeRef.current = false;
      return;
    }
    const paths = uniqueUploadPaths(incoming.map((item) => item.relativePath));
    const files = incoming.map((item, index) => ({ file: item.file, relativePath: paths[index]! }));
    const plans = planFolderUploads(files.map((item) => item.relativePath)).map((plan) => ({
      ...plan,
      root: '',
    }));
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
        folderName: uploadDateStamp(new Date(), FOLDER_DATE_ZONE),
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
    incoming.forEach((item) => {
      item.file = new File([], 'released');
    });
    if (fromQueue) setQueued([]);
    setFinished([]);
    setScreen({
      folderName: uploadDateStamp(new Date(), FOLDER_DATE_ZONE),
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
      const uploaded: Array<{ batchId: string; name: string }> = [];
      let fileOffset = 0;
      for (const plan of plans) {
        if (controller.signal.aborted) throw abortError();
        uploaded.push(await uploadPlan(plan, files, fileOffset, run, controller.signal));
        fileOffset += plan.files.length;
      }
      if (runRef.current !== run || controller.signal.aborted) return;
      setNameDrafts({});
      setNameNote('');
      setFinished(uploaded);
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

  async function saveFolderName(batchId: string) {
    const label = uploadFolderLabel(nameDrafts[batchId] ?? '');
    if (!label || savingName) return;
    setSavingName(batchId);
    setNameNote('');
    try {
      const res = await fetch(`/api/clients/${slug}/uploads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rename', batchId, folderName: label }),
      });
      const data = (await res.json()) as { folderName?: string; error?: string };
      if (!res.ok || !data.folderName) {
        setNameNote(data.error || 'Could not name that folder.');
        return;
      }
      const folderName = data.folderName;
      setFinished((current) => current.map((item) => (item.batchId === batchId ? { ...item, name: folderName } : item)));
      setNameDrafts((current) => ({ ...current, [batchId]: '' }));
    } catch {
      setNameNote('Could not name that folder.');
    } finally {
      setSavingName('');
    }
  }

  const elapsed = screen ? formatUploadDuration(now - screen.startedAt) : '';
  const remaining = ticking ? uploadTimeLeft(now - screen!.startedAt, screen!.loaded, screen!.total) : null;
  const percent = screen && screen.total > 0 ? Math.min(100, Math.round((screen.loaded / screen.total) * 100)) : 0;
  const dateSuffix = uploadDateStamp(new Date(), FOLDER_DATE_ZONE);

  return (
    <div
      className="room-upload"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void filesFromDrop(event.dataTransfer).then((files) => {
          if (ios) queueFiles(files);
          else void start(files);
        });
      }}
    >
      <p>
        {sharedDrive
          ? 'Upload files or a folder to your shared drive. They are placed in a folder with today’s date.'
          : 'Upload files or a folder to your drive. They are placed in a folder with today’s date.'}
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
        {ios ? null : (
          <button
            type="button"
            className="room-upload-btn room-upload-btn-folder"
            disabled={ticking}
            onClick={() => folderRef.current?.click()}
          >
            <FiFolder aria-hidden />
            Upload folder
          </button>
        )}
        <a href={folderUrl} target="_blank" rel="noopener noreferrer">
          {sharedDrive ? 'Open shared drive' : 'Open folder'}
        </a>
      </div>
      {ios && queued.length > 0 ? (
        <div className="room-upload-queue">
          <ul aria-label="Files to upload">
            {queued.map((item, index) => (
              <li key={`${item.relativePath}-${index}`}>
                <span>{item.relativePath.split(/[/\\]/).pop()}</span>
                <span>{formatUploadSize(item.file.size)}</span>
                <button
                  type="button"
                  className="room-upload-remove"
                  disabled={ticking}
                  onClick={() => setQueued((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="room-upload-btn" disabled={ticking} onClick={() => void start(queued, true)}>
            Upload {queued.length === 1 ? '1 file' : `${queued.length} files`}
          </button>
        </div>
      ) : null}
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
          if (ios) queueFiles(picked);
          else void start(picked);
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
        <div className="room-upload-named">
          <ul className="room-upload-list" aria-live="polite">
            {finished.map((item) => (
              <li key={item.batchId} data-state="done">
                <span>{item.name}</span>
                <span>Uploaded</span>
              </li>
            ))}
          </ul>
          {finished.map((item) => {
            const draft = uploadFolderLabel(nameDrafts[item.batchId] ?? '');
            return (
              <div key={item.batchId} className="room-upload-name">
                <label>
                  <span>Folder name</span>
                  <input
                    type="text"
                    value={nameDrafts[item.batchId] ?? ''}
                    maxLength={120}
                    disabled={savingName === item.batchId}
                    placeholder="Optional"
                    aria-describedby={`room-upload-name-${item.batchId}`}
                    onChange={(event) => {
                      const value = event.target.value;
                      setNameDrafts((current) => ({ ...current, [item.batchId]: value }));
                      setNameNote('');
                    }}
                  />
                </label>
                <small id={`room-upload-name-${item.batchId}`}>
                  {draft ? `Saved as ${draft} ${dateSuffix}` : `Saved as ${item.name}`}
                </small>
                <button
                  type="button"
                  className="room-upload-btn"
                  disabled={!draft || savingName === item.batchId}
                  onClick={() => void saveFolderName(item.batchId)}
                >
                  Save name
                </button>
              </div>
            );
          })}
          {nameNote ? <p className="room-upload-name-note">{nameNote}</p> : null}
        </div>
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
                {screen.fileLabel ? ` · ${screen.fileLabel}` : ''}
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
