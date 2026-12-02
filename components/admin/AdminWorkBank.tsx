'use client';

import { projects } from '@/lib/studio-content';
import { projectSlug } from '@/lib/published-portfolio';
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
  type CaseCopy,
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
  const [copies, setCopies] = useState<Record<string, CaseCopy>>({});
  const [copyDraft, setCopyDraft] = useState<(CaseCopy & { slug: string; client: string }) | null>(null);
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
      const data = (await res.json().catch(() => ({}))) as { pieces?: WorkPiece[]; tags?: WorkTagDef[]; copies?: Record<string, CaseCopy>; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not load the work bank.');
      setPieces(Array.isArray(data.pieces) ? data.pieces : []);
      setCopies(data.copies && typeof data.copies === 'object' ? data.copies : {});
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
    setCopyDraft(null);
    setDraft({
      id: piece.id,
      title: piece.title,
      client: piece.client,
      year: piece.year,
      imageUrl: piece.imageUrl,
      gumletUrl: piece.gumletUrl,
      tags: piece.tags,
      stat: piece.stat,
      placement: { ...DEFAULT_PLACEMENT, ...piece.placement, sections: piece.placement?.sections ?? [] },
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
      const isStudy = draft.placement.portfolio === 'project';
      const tags = draft.tags.length ? draft.tags : [draft.placement.category === 'Film' ? 'video' : draft.placement.category === 'Animation' ? 'animation' : 'design'];
      const payload = {
        title: draft.title,
        client: draft.client,
        year: draft.year,
        imageUrl,
        gumletUrl: draft.gumletUrl,
        tags,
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
      setNotice(draft.id ? (isStudy ? 'Case study updated.' : 'Piece updated.') : (isStudy ? 'Case study created.' : 'Piece added to the bank.'));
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

  async function saveCopy() {
    if (!copyDraft || busy) return;
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/work/case-copy', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(copyDraft),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save that case study.');
      setCopyDraft(null);
      setNotice('Case study text saved.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that case study.');
    } finally {
      setBusy(null);
    }
  }

  function editSiteCopy(slug: string) {
    const project = projects.find((item) => item.slug === slug);
    const saved = copies[slug];
    const parent = allParents.find((item) => item.slug === slug);
    setNotice(null);
    setError(null);
    setCopyDraft({
      slug,
      client: parent?.client || project?.client || '',
      title: saved?.title || project?.title || '',
      introduction: saved?.introduction || project?.introduction || '',
      role: saved?.role || project?.role || '',
      sections: (saved?.sections?.length ? saved.sections : project?.sections) ?? [],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function begin(next: Draft) {
    setNotice(null);
    setError(null);
    setCopyDraft(null);
    setDraft(next);
    setFormKey((key) => key + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const studioParents = projects.map(p => ({ slug: p.slug, client: p.client, title: p.title, editableId: null as string | null }));
  const bankParents = pieces.filter(p => p.placement?.portfolio === 'project')
    .map(p => ({ slug: projectSlug(p.id), client: p.client || 'Anim-8', title: p.title, editableId: p.id }));
  const allParents = [...studioParents, ...bankParents];
  const parents = allParents.filter(p => p.slug !== projectSlug(draft.id || ''));
  const still = previewUrl || pieceStill(draft);
  const isStudy = draft.placement.portfolio === 'project';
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
          These are case studies and the pieces inside them. Create a case study to publish a project page, then add pieces to it. Homepage Selected work is chosen under Homepage credits.
        </p>
      </div>

      {error ? <p className={adminAlertError}>{error}</p> : null}
      {notice ? <p className={adminAlertSuccess}>{notice}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={adminBtnPrimary} onClick={() => begin({ ...EMPTY, placement: { ...DEFAULT_PLACEMENT, portfolio: 'project' } })}>
          New case study
        </button>
        <button type="button" className={adminBtnSecondary} onClick={() => begin(EMPTY)}>
          Add a piece
        </button>
      </div>

      {copyDraft ? (
        <section className={adminCard}>
          <h2 className="mb-4 text-sm font-black uppercase tracking-tight text-white">Edit {copyDraft.client}</h2>
          <div className="grid max-w-2xl gap-3">
            <label className={adminLabel}>Headline
              <input className={adminInput} maxLength={120} value={copyDraft.title} onChange={e => setCopyDraft({ ...copyDraft, title: e.target.value })} />
            </label>
            <label className={adminLabel}>Introduction
              <textarea className={adminInput} maxLength={2000} rows={4} value={copyDraft.introduction} onChange={e => setCopyDraft({ ...copyDraft, introduction: e.target.value })} />
            </label>
            <label className={adminLabel}>Our involvement
              <textarea className={adminInput} maxLength={600} rows={3} value={copyDraft.role} onChange={e => setCopyDraft({ ...copyDraft, role: e.target.value })} />
            </label>
            <div className="grid gap-3">
              <span className={adminLabel}>Page sections</span>
              {copyDraft.sections.map((section, index) => (
                <div key={index} className="grid gap-2 rounded-lg border border-white/10 p-3">
                  <input className={adminInput} maxLength={80} placeholder="Section heading" value={section.title}
                    onChange={e => setCopyDraft({ ...copyDraft, sections: copyDraft.sections.map((item, i) => i === index ? { ...item, title: e.target.value } : item) })} />
                  <textarea className={adminInput} maxLength={1200} rows={3} placeholder="Section text" value={section.text}
                    onChange={e => setCopyDraft({ ...copyDraft, sections: copyDraft.sections.map((item, i) => i === index ? { ...item, text: e.target.value } : item) })} />
                  <button type="button" className={`${adminBtnGhost} w-fit`} onClick={() => setCopyDraft({ ...copyDraft, sections: copyDraft.sections.filter((_, i) => i !== index) })}>
                    Remove section
                  </button>
                </div>
              ))}
              {copyDraft.sections.length < 6 ? (
                <button type="button" className={`${adminBtnSecondary} w-fit`} onClick={() => setCopyDraft({ ...copyDraft, sections: [...copyDraft.sections, { title: '', text: '' }] })}>
                  Add a section
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={adminBtnPrimary} disabled={busy !== null} onClick={() => void saveCopy()}>
                {busy === 'save' ? 'Saving…' : 'Save case study text'}
              </button>
              <button type="button" className={adminBtnSecondary} disabled={busy !== null} onClick={() => setCopyDraft(null)}>Cancel</button>
            </div>
          </div>
        </section>
      ) : (
      <section className={adminCard}>
        <h2 className="mb-4 text-sm font-black uppercase tracking-tight text-white">
          {isStudy ? (draft.id ? 'Edit case study' : 'New case study') : (draft.id ? 'Edit piece' : 'Add a piece')}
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
            {isStudy ? null : (
              <label className={adminLabel}>Case study
                <span className="mb-1.5 block text-[10px] font-medium normal-case tracking-normal text-text-muted">
                  This piece is added to that project page.
                </span>
                <select className={adminInput} value={draft.placement.portfolio} onChange={e => place({ portfolio: e.target.value })}>
                  <option value="">Not assigned</option>
                  <optgroup label="Assign to a case study">
                    {parents.map(p => <option key={p.slug} value={p.slug}>{p.client} / {p.title}</option>)}
                  </optgroup>
                  {draft.placement.portfolio && !parents.some(p => p.slug === draft.placement.portfolio) &&
                    <option value={draft.placement.portfolio}>Previously linked project (unpublished)</option>}
                </select>
              </label>
            )}
            <label className={adminLabel}>
              {isStudy ? 'Headline' : 'Piece title'}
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
            {isStudy ? (
              <>
                <label className={adminLabel}>Category
                  <select className={adminInput} value={draft.placement.category}
                    onChange={e => place({ category: e.target.value as WorkPlacement['category'] })}>
                    {['Design', 'Film', 'Animation'].map(c => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className={adminLabel}>Introduction
                  <textarea className={adminInput} maxLength={2000} rows={4} value={draft.placement.description}
                    onChange={e => place({ description: e.target.value })} />
                </label>
                <label className={adminLabel}>Our involvement
                  <textarea className={adminInput} maxLength={600} rows={3} value={draft.placement.role}
                    onChange={e => place({ role: e.target.value })} />
                </label>
                <div className="grid gap-3">
                  <span className={adminLabel}>Page sections</span>
                  {draft.placement.sections.map((section, index) => (
                    <div key={index} className="grid gap-2 rounded-lg border border-white/10 p-3">
                      <input className={adminInput} maxLength={80} placeholder="Section heading" value={section.title}
                        onChange={e => place({ sections: draft.placement.sections.map((item, i) => i === index ? { ...item, title: e.target.value } : item) })} />
                      <textarea className={adminInput} maxLength={1200} rows={3} placeholder="Section text" value={section.text}
                        onChange={e => place({ sections: draft.placement.sections.map((item, i) => i === index ? { ...item, text: e.target.value } : item) })} />
                      <button type="button" className={`${adminBtnGhost} w-fit`} onClick={() => place({ sections: draft.placement.sections.filter((_, i) => i !== index) })}>
                        Remove section
                      </button>
                    </div>
                  ))}
                  {draft.placement.sections.length < 6 ? (
                    <button type="button" className={`${adminBtnSecondary} w-fit`} onClick={() => place({ sections: [...draft.placement.sections, { title: '', text: '' }] })}>
                      Add a section
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}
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
            {isStudy ? null : (
              <label className={adminLabel}>Text on the case study
                <textarea className={adminInput} maxLength={2000} rows={3} value={draft.placement.description}
                  onChange={e => place({ description: e.target.value })} />
              </label>
            )}
            <fieldset className="grid gap-3 border-t border-white/10 pt-3">
              <legend className={adminLabel}>Globe</legend>
              <label className="flex items-center gap-2 text-sm text-white">
                <input type="checkbox" className={adminCheckbox} checked={draft.placement.globe}
                  onChange={e => place({ globe: e.target.checked })} /> Show on the globe
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={adminLabel}>Source format
                  <select className={adminInput} value={draft.placement.format}
                    onChange={e => place({ format: e.target.value as WorkPlacement['format'] })}>
                    <option value="landscape">Landscape (16:9)</option><option value="portrait">Portrait (9:16)</option>
                  </select>
                </label>
                <label className={adminLabel}>Display order (lowest first)
                  <input type="number" className={adminInput} min={0} max={9999} value={draft.placement.order}
                    onChange={e => place({ order: Number(e.target.value) })} />
                </label>
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={adminBtnPrimary} disabled={busy !== null} onClick={() => void save()}>
                {busy === 'convert' ? 'Converting…' : busy === 'save' ? 'Saving…' : isStudy ? (draft.id ? 'Save case study' : 'Create case study') : (draft.id ? 'Save piece' : 'Add piece')}
              </button>
              {draft.id || draft.title || draft.file || isStudy ? (
                <button
                  type="button"
                  className={adminBtnSecondary}
                  disabled={busy !== null}
                  onClick={() => begin(EMPTY)}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>
      )}

      <section className="grid gap-8">
        <h2 className="text-sm font-black uppercase tracking-tight text-white">
          {loading ? 'Loading…' : 'Case studies'}
        </h2>
        {allParents.map((parent) => {
          const children = pieces.filter((piece) => piece.placement?.portfolio === parent.slug);
          return (
            <div key={parent.slug} className="grid gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-white">{parent.client}</h3>
                  <p className="text-xs text-text-muted">{parent.title}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={adminBtnGhost} onClick={() => {
                    if (parent.editableId) {
                      const piece = pieces.find((item) => item.id === parent.editableId);
                      if (piece) edit(piece);
                      return;
                    }
                    editSiteCopy(parent.slug);
                  }}>
                    Edit text
                  </button>
                  <button type="button" className={adminBtnSecondary} onClick={() => begin({
                    ...EMPTY,
                    client: parent.client,
                    placement: { ...DEFAULT_PLACEMENT, portfolio: parent.slug },
                  })}>
                    Add a piece
                  </button>
                </div>
              </div>
              {children.length ? (
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {children.map((piece) => {
                    const src = pieceStill(piece);
                    return (
                      <li key={piece.id} className={`${adminCard} flex flex-col gap-3`}>
                        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-white/[0.03]">
                          {src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={src} alt="" className="h-full w-full object-cover" />
                          ) : null}
                        </div>
                        <div>
                          <strong className="block text-sm text-white">{piece.title}</strong>
                          <p className="mt-1 text-xs text-text-muted">{piece.placement?.description || pieceCaption(piece) || 'No caption yet'}</p>
                        </div>
                        <div className="mt-auto flex gap-2">
                          <button type="button" className={adminBtnGhost} onClick={() => edit(piece)}>Edit</button>
                          <button type="button" className={adminBtnDanger} onClick={() => void remove(piece)}>Delete</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={adminBody}>No pieces on this case study yet.</p>
              )}
            </div>
          );
        })}
        {pieces.some((piece) => piece.placement?.portfolio !== 'project' && !allParents.some((parent) => parent.slug === piece.placement?.portfolio)) ? (
          <div className="grid gap-3">
            <h3 className="text-base font-black text-white">Not on a case study</h3>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pieces.filter((piece) => piece.placement?.portfolio !== 'project' && !allParents.some((parent) => parent.slug === (piece.placement?.portfolio || ''))).map((piece) => {
                const src = pieceStill(piece);
                return (
                  <li key={piece.id} className={`${adminCard} flex flex-col gap-3`}>
                    <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-white/[0.03]">
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={src} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div>
                      <strong className="block text-sm text-white">{piece.title}</strong>
                      <p className="mt-1 text-xs text-text-muted">{pieceCaption(piece) || 'No client or year'}</p>
                    </div>
                    <div className="mt-auto flex gap-2">
                      <button type="button" className={adminBtnGhost} onClick={() => edit(piece)}>Edit</button>
                      <button type="button" className={adminBtnDanger} onClick={() => void remove(piece)}>Delete</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
