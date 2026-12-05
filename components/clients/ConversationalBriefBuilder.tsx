'use client';

import { FiMessageSquare, FiSend, FiPlus, FiX, FiFileText, FiPaperclip } from 'react-icons/fi';
import Link from 'next/link';
import { canSubmitForTeamReview } from '@/lib/conversational-brief';
import { put } from '@vercel/blob/client';
import { useEffect, useRef, useState } from 'react';
import type { BriefPatch } from '@/lib/conversational-brief';
import type { ConversationDraft } from '@/lib/conversational-brief-store';
import { ClientPortalShell } from './ClientPortalShell';
import { LiveBriefPanel } from './LiveBriefPanel';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

type Props = {
  slug: string;
  displayName: string;
  driveFolderUrl?: string;

  returnHref?: string;
  returnLabel?: string;
};

type IntegrationStatus = {
  claudeConfigured: boolean;
  asanaConfigured: boolean;
  uploadsConfigured: boolean;
};

type ApiData = {
  draft: ConversationDraft;
  integrations: IntegrationStatus;
  readyForReview?: boolean;
  stale?: boolean;
};

type PendingFile = {
  id: string;
  file: File;
  status: 'queued' | 'uploading' | 'uploaded' | 'failed';
  url?: string;
  previewUrl?: string;
  error?: string;
};

function safeBlobPathname(slug: string, fileName: string): string {
  const base = fileName
    .replace(/[^\w.\- ()]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return `client-portal/${slug}/${Date.now()}-${base || 'file'}`;
}

async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

async function uploadAttachment(slug: string, file: File): Promise<string> {
  const pathname = safeBlobPathname(slug, file.name);
  const tokenResponse = await fetch(`/api/clients/${slug}/blob`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'blob.generate-client-token',
      payload: { pathname, clientPayload: null, multipart: true },
    }),
  });
  const token = await readJson<{ clientToken?: string; error?: string }>(tokenResponse);
  if (!tokenResponse.ok || !token.clientToken) {
    throw new Error(token.error || 'Could not prepare that upload.');
  }
  const blob = await put(pathname, file, {
    access: 'public',
    token: token.clientToken,
    multipart: true,
  });
  return blob.url;
}

function operationId(): string {
  return `op_${crypto.randomUUID()}`;
}

function canResumeDraft(status: ConversationDraft['sync']['status']) {
  return status === 'idle' || status === 'failed';
}

function isImageFile(file: { name: string; type: string }): boolean {
  return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(file.name);
}

function imageExtension(file: File): string {
  if (file.type.includes('jpeg')) return 'jpg';
  if (file.type.includes('webp')) return 'webp';
  if (file.type.includes('gif')) return 'gif';
  if (file.type.includes('avif')) return 'avif';
  const match = file.name.match(/\.(png|jpe?g|gif|webp|avif|bmp)$/i);
  return match ? match[1].toLowerCase().replace('jpeg', 'jpg') : 'png';
}

/** Clipboard screenshots often arrive as "image.png". Give each one a readable name. */
function namePastedImage(file: File, index: number, alreadyQueued: number): File {
  const type = file.type.startsWith('image/') ? file.type : `image/${imageExtension(file) === 'jpg' ? 'jpeg' : imageExtension(file)}`;
  const generic = !file.name || /^(image|blob|screenshot)(\s*\(\d+\))?(\.\w+)?$/i.test(file.name);
  if (!generic) return file.type ? file : new File([file], file.name, { type });
  const number = alreadyQueued + index + 1;
  const name = number === 1 ? `Pasted image.${imageExtension(file)}` : `Pasted image ${number}.${imageExtension(file)}`;
  return new File([file], name, { type, lastModified: file.lastModified || Date.now() });
}

function clipboardImageFiles(data: DataTransfer | null, alreadyQueued: number): File[] {
  if (!data) return [];
  const fromItems = Array.from(data.items)
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
  const candidates = fromItems.length ? fromItems : Array.from(data.files);
  return candidates
    .filter((file) => file.size > 0 && isImageFile(file))
    .map((file, index) => namePastedImage(file, index, alreadyQueued));
}

function releasePreview(item: PendingFile) {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
}

function fileStatusLabel(status: PendingFile['status']): string {
  switch (status) {
    case 'queued':
      return 'Ready';
    case 'uploading':
      return 'Uploading';
    case 'uploaded':
      return 'Attached';
    case 'failed':
      return 'Failed';
    default:
      return status;
  }
}

export function ConversationalBriefBuilder({
  slug,
  displayName,
  driveFolderUrl,

  returnHref,
  returnLabel,
}: Props) {
  const [draft, setDraft] = useState<ConversationDraft | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [composer, setComposer] = useState('');
  const [files, setFiles] = useState<PendingFile[]>([]);
  const filesRef = useRef<PendingFile[]>([]);
  filesRef.current = files;
  const [busy, setBusy] = useState<string | null>('Loading your saved brief');
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<'chat' | 'brief'>('chat');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [restored, setRestored] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);

  const draftStorageKey = `anim8:conversation-draft:${slug}`;
  const composerStorageKey = `anim8:conversation-composer:${slug}`;

  async function fetchDraft(draftId?: string | null): Promise<ApiData> {
    const url = new URL(`/api/clients/${slug}/conversation`, window.location.origin);
    if (draftId) url.searchParams.set('draftId', draftId);
    const response = await fetch(url, { cache: 'no-store' });
    const data = await readJson<ApiData & { error?: string }>(response);
    if (response.status === 404 && draftId) return fetchDraft();
    if (!response.ok || !data.draft) throw new Error(data.error || 'Could not load your brief.');
    return data;
  }

  useEffect(() => {
    let cancelled = false;
    setBusy('Loading your saved brief');
    setError(null);
    const savedComposer = window.localStorage.getItem(composerStorageKey);
    setComposer(savedComposer ?? '');
    setRestored(true);
    const savedDraftId = window.localStorage.getItem(draftStorageKey);
    void (async () => {
      try {
        const data = await fetchDraft(savedDraftId);
        if (cancelled) return;
        let open = data;
        if (!canResumeDraft(data.draft.sync.status)) {
          window.localStorage.removeItem(draftStorageKey);
          window.localStorage.removeItem(composerStorageKey);
          setComposer('');
          open = await fetchDraft();
        }
        if (cancelled) return;
        setDraft(open.draft);
        setIntegrations(open.integrations);
        window.localStorage.setItem(draftStorageKey, open.draft.id);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load your brief.');
        }
      } finally {
        if (!cancelled) setBusy(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Keys are stable for this mounted client route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, loadAttempt]);

  useEffect(() => {
    return () => {
      filesRef.current.forEach(releasePreview);
    };
  }, []);

  useEffect(() => {
    if (restored) window.localStorage.setItem(composerStorageKey, composer);
  }, [composer, composerStorageKey, restored]);

  useEffect(() => {
    const thread = scrollRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [draft?.messages.length, busy]);

  useEffect(() => {
    if (pane !== 'brief') return;
    document.getElementById('live-brief-heading')?.focus();
  }, [pane]);

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('.client-portal-shell--workspace');
    const html = document.documentElement;
    const body = document.body;
    const previousHtml = html.style.overflow;
    const previousBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const viewport = window.visualViewport;
    const syncViewport = () => {
      if (!shell || !viewport) return;
      shell.style.height = `${viewport.height}px`;
      shell.style.maxHeight = `${viewport.height}px`;
    };
    syncViewport();
    viewport?.addEventListener('resize', syncViewport);
    viewport?.addEventListener('scroll', syncViewport);

    const syncBannerOffset = () => {
      const dialog = document.getElementById('cookie-banner-title')?.closest('[role="dialog"]');
      const height = dialog ? Math.ceil(dialog.getBoundingClientRect().height) + 28 : 0;
      shell?.style.setProperty('padding-bottom', height ? `${height}px` : '');
    };
    syncBannerOffset();
    const bannerObserver = new MutationObserver(syncBannerOffset);
    bannerObserver.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', syncBannerOffset);

    return () => {
      html.style.overflow = previousHtml;
      body.style.overflow = previousBody;
      viewport?.removeEventListener('resize', syncViewport);
      viewport?.removeEventListener('scroll', syncViewport);
      bannerObserver.disconnect();
      window.removeEventListener('resize', syncBannerOffset);
      if (shell) {
        shell.style.height = '';
        shell.style.maxHeight = '';
        shell.style.paddingBottom = '';
      }
    };
  }, []);

  async function callAction(
    body: Record<string, unknown>,
    options: { clearError?: boolean } = {}
  ): Promise<ApiData> {
    if (options.clearError !== false) setError(null);
    const response = await fetch(`/api/clients/${slug}/conversation`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await readJson<ApiData & { error?: string }>(response);
    if (!response.ok || !data.draft) throw new Error(data.error || 'Could not save that update.');
    setDraft(data.draft);
    setIntegrations(data.integrations);
    return data;
  }

  async function reloadDraft() {
    if (!draft) return;
    try {
      const data = await fetchDraft(draft.id);
      setDraft(data.draft);
      setIntegrations(data.integrations);
      return data.draft;
    } catch {
      // Keep the last known state; the primary error is more useful.
    }
  }

  function queueFiles(selected: File[]) {
    setError(null);
    const next = selected.filter((file) => file.size > 0);
    const current = filesRef.current;
    if (current.length + next.length > MAX_FILES) {
      setError('Five files is the maximum for one request.');
      return;
    }
    if (next.some((file) => file.size > MAX_FILE_BYTES)) {
      setError('Each file must be 50 MB or smaller.');
      return;
    }
    const total = [...current.map((item) => item.file), ...next].reduce(
      (sum, file) => sum + file.size,
      0
    );
    if (total > MAX_TOTAL_BYTES) {
      setError('Attachments must be 50 MB or less altogether. Use your Drive folder for larger files.');
      return;
    }
    const queued = next.map((file) => ({
      id: `file_${crypto.randomUUID()}`,
      file,
      status: 'queued' as const,
      previewUrl: isImageFile(file) ? URL.createObjectURL(file) : undefined,
    }));
    filesRef.current = [...current, ...queued];
    setFiles(filesRef.current);
  }

  function dropFiles(id?: string) {
    const removed = id ? filesRef.current.filter((file) => file.id === id) : filesRef.current;
    removed.forEach(releasePreview);
    const next = id ? filesRef.current.filter((file) => file.id !== id) : [];
    filesRef.current = next;
    setFiles(next);
  }

  function onChatPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (target instanceof HTMLElement) {
      const field = target.closest('input, textarea, select, [contenteditable="true"]');
      if (field && field !== inputRef.current) return;
    }
    const images = clipboardImageFiles(event.clipboardData, filesRef.current.length);
    if (!images.length) return;
    event.preventDefault();
    if (!integrations?.uploadsConfigured) {
      setError('Image uploads are unavailable here. Paste a reference link in your message.');
      return;
    }
    if (!readyToType || busy) return;
    queueFiles(images);
    const text = event.clipboardData.getData('text/plain').trim();
    if (text) {
      const field = inputRef.current;
      setComposer((current) => {
        if (!field || document.activeElement !== field) {
          return (current.trim() ? `${current.trim()}\n${text}` : text).slice(0, 12000);
        }
        const start = field.selectionStart ?? current.length;
        const end = field.selectionEnd ?? current.length;
        return (current.slice(0, start) + text + current.slice(end)).slice(0, 12000);
      });
    }
    setToolsOpen(false);
    inputRef.current?.focus();
  }

  async function uploadQueuedFiles(): Promise<Array<{ name: string; url: string; role: 'reference' }>> {
    const uploaded: Array<{ name: string; url: string; role: 'reference' }> = [];
    for (const item of files) {
      if (item.url) {
        uploaded.push({ name: item.file.name, url: item.url, role: 'reference' });
        continue;
      }
      setFiles((current) =>
        current.map((entry) => (entry.id === item.id ? { ...entry, status: 'uploading' } : entry))
      );
      try {
        const url = await uploadAttachment(slug, item.file);
        uploaded.push({ name: item.file.name, url, role: 'reference' });
        setFiles((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, status: 'uploaded', url } : entry
          )
        );
      } catch (uploadError) {
        const message = uploadError instanceof Error ? uploadError.message : 'Upload failed.';
        setFiles((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, status: 'failed', error: message } : entry
          )
        );
        throw new Error(message);
      }
    }
    return uploaded;
  }

  async function sendMessage(retry?: { id: string; text: string }) {
    if (!draft || busy) return;
    const text = retry?.text ?? composer;
    if (!text.trim() && files.length === 0) return;
    const opId = retry?.id ?? operationId();
    if (!retry) setPendingText(text.trim() || 'Sharing a reference…');
    setBusy(files.length ? 'Uploading references' : 'Reading your request');
    setError(null);
    try {
      const attachments = retry ? [] : await uploadQueuedFiles();
      setBusy('Updating the brief');
      const data = await callAction({
        action: 'message',
        draftId: draft.id,
        operationId: opId,
        text,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        attachments,
        links: [],
      });
      if (!retry) {
        setComposer('');
        dropFiles();
        window.localStorage.removeItem(composerStorageKey);
      }
      if (data.stale) setError('Your brief was edited during this reply. Check the latest draft.');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'That message did not go through.');
      const latest = await reloadDraft();
      if (!retry && latest?.messages.some(message => message.operationId === opId)) {
        setComposer('');
        dropFiles();
      }
    } finally {
      setPendingText('');
      setBusy(null);
    }
  }

  async function editBrief(patch: BriefPatch) {
    if (!draft || busy) return;
    setBusy('Saving brief');
    try {
      await callAction({
        action: 'edit',
        draftId: draft.id,
        operationId: operationId(),
        expectedVersion: draft.brief.version,
        patch,
      });
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : 'Could not save that edit.');
      await reloadDraft();
    } finally {
      setBusy(null);
    }
  }

  async function startAnotherBrief() {
    setBusy('Starting a new brief');
    setError(null);
    setPane('chat');
    setComposer('');
    setPendingText('');
    dropFiles();
    window.localStorage.removeItem(draftStorageKey);
    window.localStorage.removeItem(composerStorageKey);
    try {
      const data = await fetchDraft();
      setDraft(data.draft);
      setIntegrations(data.integrations);
      window.localStorage.setItem(draftStorageKey, data.draft.id);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Could not start another brief.');
    } finally {
      setBusy(null);
    }
  }

  async function submitBrief() {
    if (!draft || busy) return;
    setBusy('Sending your brief');
    try {
      const version = draft.brief.version;
      if (draft.approvedVersion !== version) {
        await callAction({ action: 'approve', draftId: draft.id, operationId: operationId(), expectedVersion: version });
      }
      const result = await callAction({ action: 'submit', draftId: draft.id, operationId: operationId(), expectedVersion: version });
      if (result.draft.sync.status === 'confirmed') {
        window.localStorage.removeItem(draftStorageKey);
        window.localStorage.removeItem(composerStorageKey);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'We could not confirm delivery.');
      await reloadDraft();
    } finally {
      setBusy(null);
    }
  }

  const sent = draft?.sync.status === 'confirmed';
  const deliveryLocked = draft?.sync.status === 'pending' || draft?.sync.status === 'unknown';
  const ready = Boolean(!deliveryLocked && draft && canSubmitForTeamReview(draft.brief));
  const canSend = Boolean(draft && !sent && !deliveryLocked && !busy && integrations?.claudeConfigured && (composer.trim() || files.length));
  const readyToType = Boolean(draft && !sent && !deliveryLocked && integrations?.claudeConfigured);
  const hasChat = Boolean(draft?.messages.length);
  const home = returnHref ?? `/clients/${slug}`;

  return <ClientPortalShell slug={slug} backHref={home} backLabel={returnLabel ?? 'Workspace'} session workspace>
    <div className="room-chat" onPaste={onChatPaste}>
      <header className="room-chat-head">
        <div><p className="room-kicker">{displayName}</p><h1>Project chat</h1></div>
        <button type="button" className="room-view" disabled={!draft} aria-pressed={pane === 'brief'} onClick={() => setPane(pane === 'chat' ? 'brief' : 'chat')}>
          {pane === 'chat' ? <FiFileText aria-hidden /> : <FiMessageSquare aria-hidden />}{pane === 'chat' ? 'View brief' : 'Back to chat'}
        </button>
      </header>
      {error && <div role="alert" className="room-error">{error} {!draft && !busy && <button onClick={() => setLoadAttempt(n => n + 1)}>Try again</button>}</div>}
      {deliveryLocked && <p className="room-error" role="status">{draft?.sync.status === 'pending' ? 'This request is being sent. Refresh for its delivery status.' : 'The studio is checking delivery. Your brief is saved.'} <button type="button" onClick={() => void startAnotherBrief()}>Start another brief</button></p>}
      {sent ? <section className="room-receipt" role="status"><FiFileText aria-hidden /><h2>Your brief is with the studio.</h2>
        <p>We’ll follow up with next steps in your workspace.</p>
        <div className="room-receipt-actions">
          <button type="button" className="room-action-label" onClick={() => void startAnotherBrief()}>Start another brief</button>
          <Link className="room-action-label" href={home}>Back to workspace</Link>
        </div>
      </section> :
      pane === 'brief' && draft ? <section className="room-brief">
        <LiveBriefPanel draft={draft} busy={Boolean(busy || deliveryLocked)} canSendToTeam={Boolean(integrations?.asanaConfigured)} onEdit={editBrief} onSubmit={submitBrief} />
      </section> : <>
        <section className="room-thread intake-scroll" ref={scrollRef} aria-label="Conversation">
          {!hasChat && !pendingText &&
            <div className="room-welcome">
              <span className="room-chat-icon"><FiMessageSquare size={26} aria-hidden /></span>
              <p className="room-kicker">Anim-8 AI assistant</p>
              <h2>What are you working on?</h2>
              <p>Talk it through with me. I’ll shape it into a brief the studio can use as the benchmark for the project.</p>
              {readyToType && <div className="room-starters">{[
                ['Plan a launch', 'I’m planning a launch and need help figuring out what to make.'],
                ['Scope an animation', 'I have an idea for an animation. Can we work through the scope?'],
                ['Edit existing footage', 'I have footage and want help turning it into finished content.']
              ].map(([label, text]) => <button key={label} type="button" onClick={() => { setComposer(text); inputRef.current?.focus(); }}>{label}</button>)}</div>}
            </div>}
          <div role="log" aria-live="polite" aria-relevant="additions" className="room-messages">
            {draft?.messages.map(message => <article key={message.id} className={message.role === 'client' ? 'room-message mine' : 'room-message'}>
              <strong>{message.role === 'client' ? 'You' : 'Anim-8 AI'}</strong>
              <p>{message.text || 'Shared a reference'}</p>
              {message.attachmentIds.length > 0 && <div className="room-message-images">{message.attachmentIds.map((id) => {
                const attachment = draft.brief.attachments.find((item) => item.id === id);
                if (!attachment || !isImageFile({ name: attachment.name, type: '' })) return null;
                return <a key={id} href={attachment.url} target="_blank" rel="noreferrer"><img src={attachment.url} alt={attachment.name} /></a>;
              })}<small>{message.attachmentIds.length} attached</small></div>}
              {message.status === 'failed' && message.operationId && <button disabled={!!busy || !readyToType} onClick={() => void sendMessage({ id:message.operationId!, text:message.text })}>Retry reply</button>}
            </article>)}
            {pendingText && <article className="room-message mine"><strong>You</strong><p>{pendingText}</p></article>}
          </div>
          {busy && <p className="room-chat-status" role="status">{busy}…</p>}
          {ready && !busy && <button className="room-ready" onClick={() => setPane('brief')}><FiFileText aria-hidden />Review your draft</button>}
        </section>
        <div className="room-dock">
          {integrations && !integrations.claudeConfigured && <div className="room-offline">AI chat is unavailable here. <button onClick={() => setPane('brief')}>Edit the brief directly</button></div>}
          {toolsOpen && <div className="room-toolbox">
            <button type="button" disabled={!integrations?.uploadsConfigured || !!busy} onClick={() => fileInputRef.current?.click()}><FiPaperclip aria-hidden />Attach files</button>
            {driveFolderUrl && <a href={driveFolderUrl} target="_blank" rel="noopener noreferrer">Drive folder</a>}
            <small>{integrations?.uploadsConfigured ? 'Paste an image, or attach up to 5 files, 50 MB total.' : 'Paste a reference link in your message.'}</small>
          </div>}
          {files.length > 0 && <div className="room-files">{files.map(item => <button key={item.id} disabled={!!busy} aria-label={`Remove ${item.file.name}`} onClick={() => dropFiles(item.id)}>{item.previewUrl && <img src={item.previewUrl} alt="" />}{item.file.name} · {fileStatusLabel(item.status)} <FiX aria-hidden /></button>)}</div>}
          <input ref={fileInputRef} type="file" multiple hidden onChange={e => { queueFiles(Array.from(e.target.files ?? [])); e.target.value=''; setToolsOpen(false); }} />
          <form className="room-composer" onSubmit={e => { e.preventDefault(); if (canSend) void sendMessage(); }}>
            <button type="button" className="room-add" aria-label="Message tools" aria-expanded={toolsOpen} onClick={() => setToolsOpen(!toolsOpen)}>{toolsOpen ? <FiX/> : <FiPlus/>}</button>
            <textarea ref={inputRef} rows={1} maxLength={12000} aria-label="Message the brief assistant" placeholder={integrations?.uploadsConfigured ? 'Message the studio assistant, or paste an image…' : 'Message the studio assistant…'} value={composer} disabled={!readyToType || !!busy}
              onChange={e => setComposer(e.target.value)}
              onCompositionStart={() => { composingRef.current=true; }} onCompositionEnd={() => { composingRef.current=false; }}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !composingRef.current && !e.nativeEvent.isComposing && window.matchMedia('(hover:hover) and (pointer:fine)').matches) { e.preventDefault(); if (canSend) void sendMessage(); } }} />
            <button type="submit" className="room-send" disabled={!canSend} aria-label="Send message"><FiSend aria-hidden /></button>
          </form>
        </div>
      </>}
    </div>
  </ClientPortalShell>;
}
