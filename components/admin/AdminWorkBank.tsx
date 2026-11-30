'use client';

import { projects } from '@/lib/studio-content';
import { isCatalogPieceId, projectSlug } from '@/lib/published-portfolio';
import { put } from '@vercel/blob/client';
import { useCallback, useEffect, useState } from 'react';
import {
  adminAlertError,
  adminAlertSuccess,
  adminBody,
  adminBtnDanger,
  adminBtnGhost,
  adminBtnPrimary,
  adminBtnSecondary,
  adminCard,
  adminCheckbox,
  adminInput,
  adminLabel,
  adminSectionTitle,
} from './admin-ui';
import {
  DEFAULT_PLACEMENT,
  type WorkPlacement,
  type WorkTagDef,
  WORK_TAGS,
  isBuiltinTag,
  isWorkTag,
  pieceCaption,
  pieceStill,
  workTagLabel,
  type WorkPiece,
  type WorkTag,
} from '@/lib/work-bank';
import { toLosslessWebp } from './lossless-webp';

type Draft = {
  id: string | null;
  title: string;
  client: string;
  year: string;
  imageUrl: string;
  gumletUrl: string;
  tags: WorkTag[];
  stat: string;
  file: File | null;
  placement: WorkPlacement;
  updatedAt?: string;
};

const EMPTY: Draft = {
  id: null,
  title: '',
  client: '',
  year: '',
  imageUrl: '',
  gumletUrl: '',
  tags: [],
  stat: '',
  file: null,
  placement: DEFAULT_PLACEMENT,
};

function safePathname(fileName: string): string {
  const base = fileName.replace(/[^\w.\- ()]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80);
  return `work-bank/${Date.now()}-${base || 'still'}`;
}

async function uploadStill(file: File): Promise<string> {
  const pathname = safePathname(file.name);
  const tokenRes = await fetch('/api/admin/work/blob', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'blob.generate-client-token',
      payload: { pathname, clientPayload: null, multipart: true },
    }),
  });
  const tokenData = (await tokenRes.json().catch(() => ({}))) as { clientToken?: string; error?: string };
  if (!tokenRes.ok || !tokenData.clientToken) {
    throw new Error(tokenData.error ?? 'That image did not upload.');
  }
  const blob = await put(pathname, file, {
    access: 'public',
    token: tokenData.clientToken,
    multipart: true,
  });
  return blob.url;
}

export function AdminWorkBank() {
  const [pieces, setPieces] = useState<WorkPiece[]>([]);
  const [customTags, setCustomTags] = useState<WorkTagDef[]>([]);
  const [tagName, setTagName] = useState('');
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'convert' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/work', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as { pieces?: WorkPiece[]; tags?: WorkTagDef[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not load the work bank.');
      setPieces(Array.isArray(data.pieces) ? data.pieces : []);
      setCustomTags(Array.isArray(data.tags) ? data.tags.filter((tag) => tag && isWorkTag(tag.id) && !isBuiltinTag(tag.id)) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the work bank.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!draft.file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(draft.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [draft.file]);

  function edit(piece: WorkPiece) {
    setNotice(null);
    setError(null);
    setDraft({
      id: piece.id,
      title: piece.title,
      client: piece.client,
      year: piece.year,
      imageUrl: piece.imageUrl,
      gumletUrl: piece.gumletUrl,
      tags: piece.tags,
      stat: piece.stat,
      placement: piece.placement || DEFAULT_PLACEMENT,
      updatedAt: piece.updatedAt,
      file: null,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function toggleTag(tag: WorkTag) {
    setDraft((current) => ({
      ...current,
      tags: current.tags.includes(tag) ? current.tags.filter((item) => item !== tag) : [...current.tags, tag],
    }));
  }

  async function addTag() {
    const label = tagName.trim();
    if (!label || busy) return;
    setError(null);
    try {
      const res = await fetch('/api/admin/work/tags', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label }),
      });
      const data = (await res.json().catch(() => ({}))) as { tag?: WorkTagDef; error?: string };
      if (!res.ok || !data.tag) throw new Error(data.error ?? 'Could not add that tag.');
      const tag = data.tag;
      if (!isBuiltinTag(tag.id)) {
        setCustomTags((current) => current.some((item) => item.id === tag.id) ? current : [...current, tag]);
      }
      setDraft((current) => current.tags.includes(tag.id) ? current : { ...current, tags: [...current.tags, tag.id] });
      setTagName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add that tag.');
    }
  }

  async function save() {
    if (busy) return;
    setError(null);
    setNotice(null);
    try {
      let imageUrl = draft.imageUrl;
      if (draft.file) {
        setBusy('convert');
        const webp = await toLosslessWebp(draft.file);
        setBusy('save');
        imageUrl = await uploadStill(webp);
      } else {
        setBusy('save');
      }
      const payload = {
        title: draft.title,
        client: draft.client,
        year: draft.year,
        imageUrl,
        gumletUrl: draft.gumletUrl,
        tags: draft.tags,
        stat: draft.stat,
        placement: draft.placement,
      };
      const res = await fetch(draft.id ? `/api/admin/work/${draft.id}` : '/api/admin/work', {
        method: draft.id ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json', ...(draft.updatedAt && { 'X-Work-Revision': draft.updatedAt }) },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save that piece.');
      setDraft(EMPTY);
      setFormKey((key) => key + 1);
      setNotice(draft.id ? 'Piece updated.' : 'Piece added to the bank.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that piece.');
    } finally {
      setBusy(null);
    }
  }

  async function remove(piece: WorkPiece) {
    if (!window.confirm(`Remove “${piece.title}” from the work bank?`)) return;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/work/${piece.id}`, { method: 'DELETE', headers: { 'X-Work-Revision': piece.updatedAt || '' } });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not delete that piece.');
      if (draft.id === piece.id) setDraft(EMPTY);
      setNotice('Piece removed.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete that piece.');
    }
  }

  function place(update: Partial<WorkPlacement>) {
    setDraft(current => ({ ...current, placement: { ...current.placement, ...update } }));
  }

  const parents = [...projects.map(p => ({ slug: p.slug, title: p.client + ' / ' + p.title })),
    ...pieces.filter(p => p.id !== draft.id && p.placement?.portfolio === 'project')
      .map(p => ({ slug: projectSlug(p.id), title: p.title }))];
  const still = previewUrl || pieceStill(draft);
  const tagChoices: WorkTagDef[] = [
    ...WORK_TAGS,
    ...customTags.filter((tag) => !isBuiltinTag(tag.id)),
  ];
  for (const id of [...draft.tags, ...pieces.flatMap((piece) => piece.tags)]) {
    if (!tagChoices.some((tag) => tag.id === id)) tagChoices.push({ id, label: workTagLabel(id, customTags) });
  }

  return (
    <div className="grid gap-8">
      <div>
        <h1 className={adminSectionTitle}>Work bank</h1>
        <p className={`${adminBody} mt-2 max-w-2xl`}>
          This list is the portfolio. Add, edit, or delete a piece here and the globe follows. Show on the globe puts it in the 3D portfolio. The homepage Selected work row stays its own set of four projects.
        </p>
      </div>

      {error ? <p className={adminAlertError}>{error}</p> : null}
      {notice ? <p className={adminAlertSuccess}>{notice}</p> : null}

      <section className={adminCard}>
        <h2 className="mb-4 text-sm font-black uppercase tracking-tight text-white">
          {draft.id ? 'Edit piece' : 'Add a piece'}
        </h2>
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <div className="relative aspect-[4/5] overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
            {still ? (
              // Admin preview of a blob or Gumlet still. next/image is not configured for those hosts.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={still} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full place-items-center px-4 text-center text-xs text-text-muted">
                Still or Gumlet thumbnail
              </span>
            )}
            {draft.stat.trim() ? (
              <span className="absolute left-2 top-2 rounded-full bg-brand-lime px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-brand-black">
                {draft.stat}
              </span>
            ) : null}
          </div>
          <div className="grid gap-3">
            <label className={adminLabel}>
              Project title
              <input
                className={adminInput}
                value={draft.title}
                maxLength={120}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={adminLabel}>
                Client
                <input
                  className={adminInput}
                  value={draft.client}
                  maxLength={80}
                  onChange={(event) => setDraft((current) => ({ ...current, client: event.target.value }))}
                />
              </label>
              <label className={adminLabel}>
                Year
                <input
                  className={adminInput}
                  value={draft.year}
                  maxLength={16}
                  placeholder="2025"
                  onChange={(event) => setDraft((current) => ({ ...current, year: event.target.value }))}
                />
              </label>
            </div>
            <label className={adminLabel}>
              Still
              <span className="mb-1.5 block text-[10px] font-medium normal-case tracking-normal text-text-muted">
                Saved as lossless WebP. A GIF keeps its first frame.
              </span>
              <input
                key={formKey}
                className={`${adminInput} file:mr-3 file:rounded file:border-0 file:bg-white/10 file:px-2 file:py-1 file:text-xs file:text-white`}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setDraft((current) => ({ ...current, file }));
                }}
              />
            </label>
            {draft.imageUrl && !draft.file ? (
              <button
                type="button"
                className={`${adminBtnGhost} w-fit`}
                onClick={() => setDraft((current) => ({ ...current, imageUrl: '' }))}
              >
                Remove current still
              </button>
            ) : null}
            <label className={adminLabel}>
              Gumlet link
              <input
                className={adminInput}
                value={draft.gumletUrl}
                placeholder="https://play.gumlet.io/embed/…"
                onChange={(event) => setDraft((current) => ({ ...current, gumletUrl: event.target.value }))}
              />
            </label>
            <label className={adminLabel}>
              Stat
              <span className="mb-1.5 block text-[10px] font-medium normal-case tracking-normal text-text-muted">
                Optional. Clients see this on the piece, like 1M+ views.
              </span>
              <input
                className={adminInput}
                value={draft.stat}
                maxLength={32}
                placeholder="1M+ views"
                onChange={(event) => setDraft((current) => ({ ...current, stat: event.target.value }))}
              />
            </label>
            <fieldset>
              <legend className={adminLabel}>Tags</legend>
              <div className="flex flex-wrap gap-2">
                {tagChoices.map((tag) => {
                  const on = draft.tags.includes(tag.id);
                  return (
                    <label
                      key={tag.id}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs ${
                        on ? 'border-brand-cyan/50 bg-brand-cyan/10 text-white' : 'border-white/10 text-text-muted'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className={adminCheckbox}
                        checked={on}
                        onChange={() => toggleTag(tag.id)}
                      />
                      {tag.label}
                    </label>
                  );
                })}
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  className={adminInput}
                  value={tagName}
                  maxLength={32}
                  placeholder="New tag"
                  aria-label="New tag"
                  onChange={(event) => setTagName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void addTag();
                    }
                  }}
                />
                <button type="button" className={adminBtnSecondary} disabled={!tagName.trim()} onClick={() => void addTag()}>
                  Add tag
                </button>
              </div>
            </fieldset>
            <fieldset className="grid gap-3 border-t border-white/10 pt-3">
              <legend className={adminLabel}>Website publishing</legend>
              <p className="text-xs text-text-muted">Selected work stays as the four homepage features. Checking this puts the piece on the globe. A standalone project is its own case study and also joins the globe.</p>
              <label className="flex items-center gap-2 text-sm text-white">
                <input type="checkbox" className={adminCheckbox} checked={draft.placement.globe}
                  onChange={e => place({ globe: e.target.checked })} /> Show on the globe
              </label>
              <p className="text-xs text-text-muted">Use this to put a piece on the globe without making it a project, or to feature a module beside its case study.</p>
              <label className={adminLabel}>Portfolio placement
                <select className={adminInput} value={draft.placement.portfolio} onChange={e => place({ portfolio: e.target.value })}>
                  <option value="">Off the portfolio</option>
                  <option value="project">Create a standalone project</option>
                  <optgroup label="Add to a project">
                    {parents.map(p => <option key={p.slug} value={p.slug}>{p.title}</option>)}
                  </optgroup>
                  {draft.placement.portfolio && draft.placement.portfolio !== 'project' &&
                    !parents.some(p => p.slug === draft.placement.portfolio) &&
                    <option value={draft.placement.portfolio}>Previously linked project (unpublished)</option>}
                </select>
              </label>
              {(draft.placement.globe || draft.placement.portfolio) && <>
                <label className={adminLabel}>Public description
                  <textarea className={adminInput} maxLength={2000} rows={3} value={draft.placement.description}
                    onChange={e => place({ description: e.target.value })} />
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className={adminLabel}>Source format
                    <select className={adminInput} value={draft.placement.format}
                      onChange={e => place({ format: e.target.value as WorkPlacement['format'] })}>
                      <option value="landscape">Landscape (16:9)</option><option value="portrait">Portrait (9:16)</option>
                    </select>
                  </label>
                  {draft.placement.portfolio === 'project' && <label className={adminLabel}>Portfolio category
                    <select className={adminInput} value={draft.placement.category}
                      onChange={e => place({ category: e.target.value as WorkPlacement['category'] })}>
                      {['Design','Film','Animation'].map(c => <option key={c}>{c}</option>)}
                    </select>
                  </label>}
                  <label className={adminLabel}>Display order (lowest first)
                    <input type="number" className={adminInput} min={0} max={9999} value={draft.placement.order}
                      onChange={e => place({ order: Number(e.target.value) })} />
                  </label>
                </div>
              </>}
            </fieldset>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={adminBtnPrimary} disabled={busy !== null} onClick={() => void save()}>
                {busy === 'convert' ? 'Converting…' : busy === 'save' ? 'Saving…' : draft.id ? 'Save changes' : 'Add to bank'}
              </button>
              {draft.id || draft.title || draft.file ? (
                <button
                  type="button"
                  className={adminBtnSecondary}
                  disabled={busy !== null}
                  onClick={() => {
                    setDraft(EMPTY);
                    setFormKey((key) => key + 1);
                  }}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-black uppercase tracking-tight text-white">
          {loading ? 'Loading…' : `${pieces.length} piece${pieces.length === 1 ? '' : 's'}`}
        </h2>
        {pieces.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pieces.map((piece) => {
              const src = pieceStill(piece);
              return (
                <li key={piece.id} className={`${adminCard} flex flex-col gap-3`}>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-white/[0.03]">
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    ) : null}
                    {piece.stat ? (
                      <span className="absolute left-2 top-2 rounded-full bg-brand-lime px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-brand-black">
                        {piece.stat}
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <strong className="block text-sm text-white">{piece.title}</strong>
                    <p className="mt-1 text-xs text-text-muted">{pieceCaption(piece) || 'No client or year'}</p>
                  </div>
                  <p className="text-[11px] text-text-muted">{piece.tags.map((tag) => workTagLabel(tag, customTags)).join(' · ')}</p>
                  <p className="text-xs text-text-muted">{(() => {
                    const globe = piece.placement?.globe ? 'Globe' : '';
                    const link = piece.placement?.portfolio || '';
                    const parent = parents.find(p => p.slug === link)?.title;
                    if (link === 'project') return [globe, 'Portfolio project'].filter(Boolean).join(' · ');
                    if (link && isCatalogPieceId(piece.id)) return [globe || 'Off the globe', parent || 'Case study'].join(' · ');
                    if (link) return [globe, 'Project module · ' + (parent || 'Unpublished project')].filter(Boolean).join(' · ');
                    return globe || 'Brief builder only';
                  })()}</p>
                  <div className="mt-auto flex gap-2">
                    <button type="button" className={adminBtnGhost} onClick={() => edit(piece)}>
                      Edit
                    </button>
                    <button type="button" className={adminBtnDanger} onClick={() => void remove(piece)}>
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : loading ? null : (
          <p className={adminBody}>Nothing in the bank yet. The brief builder stays empty until a piece is added.</p>
        )}
      </section>
    </div>
  );
}
