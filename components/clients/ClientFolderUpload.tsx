'use client';

import { useRef, useState } from 'react';
import { FiUpload } from 'react-icons/fi';
import { MAX_UPLOAD_BATCH, MAX_UPLOAD_BYTES } from '@/lib/client-drive-upload';

type Item = {
  id: string;
  name: string;
  state: 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
};

function putFile(url: string, file: File, mimeType: string, onProgress: (ratio: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error('Could not upload that file.'));
    };
    xhr.onerror = () => reject(new Error('Could not upload that file.'));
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
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);

  function patch(id: string, next: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...next } : item)));
  }

  async function start(files: File[]) {
    const batch = files.filter((file) => file.size > 0).slice(0, MAX_UPLOAD_BATCH);
    if (!batch.length || busy) return;
    const oversized = batch.find((file) => file.size > MAX_UPLOAD_BYTES);
    if (oversized) {
      const id = crypto.randomUUID();
      setItems((current) => [...current, { id, name: oversized.name, state: 'error', progress: 0, error: 'Files need to be 20 GB or smaller.' }]);
      return;
    }

    setBusy(true);
    const queued = batch.map((file) => ({ id: crypto.randomUUID(), file }));
    setItems((current) => [
      ...current,
      ...queued.map(({ id, file }) => ({ id, name: file.name, state: 'uploading' as const, progress: 0 })),
    ]);

    for (const { id, file } of queued) {
      try {
        const mimeType = file.type || 'application/octet-stream';
        const res = await fetch(`/api/clients/${slug}/uploads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, mimeType, size: file.size }),
        });
        const data = (await res.json()) as { uploadUrl?: string; mimeType?: string; error?: string };
        if (!res.ok || !data.uploadUrl) throw new Error(data.error || 'Could not start the upload.');
        await putFile(data.uploadUrl, file, data.mimeType || mimeType, (progress) => patch(id, { progress }));
        patch(id, { state: 'done', progress: 1 });
      } catch (err) {
        patch(id, {
          state: 'error',
          error: err instanceof Error ? err.message : 'Could not upload that file.',
        });
      }
    }
    setBusy(false);
  }

  return (
    <div
      className="room-upload"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void start(Array.from(event.dataTransfer.files));
      }}
    >
      <p>
        {sharedDrive
          ? 'Add footage, images, or any other files. They go straight into your shared drive.'
          : 'Add footage, images, or any other files. They go straight into your folder.'}
      </p>
      <div className="room-upload-actions">
        <button type="button" className="room-upload-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
          <FiUpload aria-hidden />
          {busy ? 'Uploading…' : 'Upload files'}
        </button>
        <a href={folderUrl} target="_blank" rel="noopener noreferrer">
          {sharedDrive ? 'Open shared drive' : 'Open folder'}
        </a>
      </div>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        multiple
        aria-label="Upload files"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void start(files);
        }}
      />
      {items.length > 0 ? (
        <ul className="room-upload-list" aria-live="polite">
          {items.map((item) => (
            <li key={item.id} data-state={item.state}>
              <span>{item.name}</span>
              <span>
                {item.state === 'done'
                  ? 'Uploaded'
                  : item.state === 'error'
                    ? item.error
                    : `${Math.round(item.progress * 100)}%`}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
