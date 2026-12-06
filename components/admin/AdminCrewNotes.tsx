'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AdminDatePicker } from './AdminDatePicker';
import {
  adminAlertError,
  adminBody,
  adminBtnDanger,
  adminBtnGhost,
  adminBtnPrimary,
  adminCard,
  adminInput,
  adminLabel,
  adminSelect,
  adminSelectChevronStyle,
} from './admin-ui';
import {
  CREW_NOTE_BODY_MAX,
  CREW_NOTE_CATEGORIES,
  CREW_NOTE_CATEGORY_LABELS,
  categoryCounts,
  formatPublishedDate,
  isCrewNoteCategory,
  isQuarterKey,
  notesForQuarter,
  quarterKeyFromDate,
  quarterKeysForReader,
  quarterLabel,
  quarterRangeLabel,
  shiftQuarter,
  type CrewNote,
  type CrewNoteCategory,
  type CrewNoteSubject,
} from '@/lib/crew-notes';
import { studioTodayDateString } from '@/lib/studio-date';

type View = {
  email: string;
  quarter: string;
  category: CrewNoteCategory | 'all';
};

type EditState = {
  id: string;
  crewEmail: string;
  category: CrewNoteCategory;
  publishedOn: string;
  body: string;
};

const TONE: Record<CrewNoteCategory, string> = {
  general: 'border-white/25 bg-white/10 text-white',
  disciplinary: 'border-brand-pink/40 bg-brand-pink/10 text-brand-pink',
  goals: 'border-brand-cyan/40 bg-brand-cyan/10 text-brand-cyan',
  pay: 'border-brand-lime/40 bg-brand-lime/10 text-brand-lime',
};

function chipClass(active: boolean, tone: 'all' | CrewNoteCategory): string {
  const base =
    'inline-flex items-center justify-center rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider font-mono transition';
  if (!active) {
    return `${base} border-white/15 bg-white/[0.03] text-text-muted hover:border-white/30 hover:text-white`;
  }
  if (tone === 'all') return `${base} border-white/40 bg-white/10 text-white`;
  return `${base} ${TONE[tone]}`;
}

function personLabel(person: CrewNoteSubject, people: CrewNoteSubject[]): string {
  const name = person.name.trim() || person.email;
  const duplicate =
    people.filter((item) => item.name.trim().toLowerCase() === person.name.trim().toLowerCase()).length > 1;
  const base = duplicate ? `${name} · ${person.email}` : name;
  return person.active ? base : `${base} (inactive)`;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export function AdminCrewNotes() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const formId = useId();
  const today = studioTodayDateString();
  const todayQuarter = quarterKeyFromDate(today) ?? '';

  const email = (searchParams.get('email') ?? '').trim().toLowerCase();
  const quarterParam = searchParams.get('quarter') ?? '';
  const quarter = isQuarterKey(quarterParam) ? quarterParam : todayQuarter;
  const categoryParam = searchParams.get('category') ?? 'all';
  const category: CrewNoteCategory | 'all' = isCrewNoteCategory(categoryParam) ? categoryParam : 'all';
  const view: View = { email, quarter, category };

  const [notes, setNotes] = useState<CrewNote[] | null>(null);
  const [members, setMembers] = useState<CrewNoteSubject[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [draftCategory, setDraftCategory] = useState<CrewNoteCategory | ''>('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftDate, setDraftDate] = useState(today);
  const [draftBody, setDraftBody] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/crew/notes', { cache: 'no-store' });
    if (!res.ok) throw new Error(await readError(res, 'Could not load crew notes.'));
    const data = (await res.json()) as { notes?: CrewNote[]; members?: CrewNoteSubject[] };
    setNotes(data.notes ?? []);
    setMembers(data.members ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
        if (!cancelled) setLoadError(null);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Could not load crew notes.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    if (category !== 'all') {
      setDraftCategory((current) => current || category);
    }
  }, [category]);

  const people = [...(members ?? [])].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const subject = people.find((person) => person.email.toLowerCase() === email) ?? null;
  const unknownSubject = Boolean(email && members && !subject);

  function writeQuery(next: View) {
    const serialize = (value: View) => {
      const params = new URLSearchParams();
      if (value.email) params.set('email', value.email);
      if (value.quarter) params.set('quarter', value.quarter);
      if (value.category !== 'all') params.set('category', value.category);
      return params.toString();
    };
    if (serialize(next) === serialize(view)) return;
    const qs = serialize(next);
    router.replace(qs ? `/admin/crew/notes?${qs}` : '/admin/crew/notes', { scroll: false });
  }

  const inQuarter = notesForQuarter(notes ?? [], { quarterKey: quarter, crewEmail: email || undefined });
  const visible = category === 'all' ? inQuarter : inQuarter.filter((note) => note.category === category);
  const counts = categoryCounts(inQuarter);
  const quarterOptions = quarterKeysForReader(notes ?? [], {
    crewEmail: email || undefined,
    viewed: quarter,
    today: todayQuarter,
  });
  const filedQuarter = quarterKeyFromDate(draftDate);
  const previousQuarter = shiftQuarter(quarter, -1);
  const nextQuarter = shiftQuarter(quarter, 1);
  const crewEmailForDraft = email || draftEmail;
  const canPublish = !publishing && !unknownSubject;

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setListError(null);
    if (!crewEmailForDraft) {
      setFormError('Choose a crew member.');
      return;
    }
    if (!draftCategory) {
      setFormError('Choose a note type.');
      return;
    }
    if (!filedQuarter) {
      setFormError('Choose the date this note is published.');
      return;
    }
    if (!draftBody.trim()) {
      setFormError('Write a note before publishing.');
      return;
    }
    setPublishing(true);
    try {
      const res = await fetch('/api/admin/crew/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crewEmail: crewEmailForDraft,
          category: draftCategory,
          body: draftBody,
          publishedOn: draftDate,
        }),
      });
      if (!res.ok) {
        setFormError(await readError(res, 'Could not publish the note.'));
        return;
      }
      setDraftBody('');
      setDraftDate(studioTodayDateString());
      await load();
      writeQuery({
        email: view.email && view.email !== crewEmailForDraft ? crewEmailForDraft : view.email,
        quarter: filedQuarter,
        category: view.category !== 'all' && view.category !== draftCategory ? draftCategory : view.category,
      });
    } catch {
      setFormError('Could not publish the note.');
    } finally {
      setPublishing(false);
    }
  }

  function startEdit(note: CrewNote) {
    setConfirmDeleteId(null);
    setEditError(null);
    setEditing({
      id: note.id,
      crewEmail: note.crewEmail,
      category: note.category,
      publishedOn: note.publishedOn,
      body: note.body,
    });
  }

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const nextQuarter = quarterKeyFromDate(editing.publishedOn);
    if (!nextQuarter) {
      setEditError('Choose the date this note is published.');
      return;
    }
    setEditError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/crew/notes/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing),
      });
      if (!res.ok) {
        setEditError(await readError(res, 'Could not save the note.'));
        return;
      }
      const savedEmail = editing.crewEmail;
      const savedCategory = editing.category;
      setEditing(null);
      await load();
      writeQuery({
        email: view.email && view.email !== savedEmail ? savedEmail : view.email,
        quarter: nextQuarter,
        category: view.category !== 'all' && view.category !== savedCategory ? savedCategory : view.category,
      });
    } catch {
      setEditError('Could not save the note.');
    } finally {
      setSaving(false);
    }
  }

  async function removeNote(id: string) {
    setDeletingId(id);
    setListError(null);
    try {
      const res = await fetch(`/api/admin/crew/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        setListError(await readError(res, 'Could not delete the note.'));
        return;
      }
      if (editing?.id === id) setEditing(null);
      setConfirmDeleteId(null);
      await load();
    } catch {
      setListError('Could not delete the note.');
    } finally {
      setDeletingId(null);
    }
  }

  const groups = groupVisible(visible, people);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/crew"
          className="text-[10px] font-bold uppercase tracking-widest text-text-muted transition hover:text-brand-cyan font-mono"
        >
          Crew directory
        </Link>
        <h1 className="mt-2 text-2xl font-black uppercase tracking-tight text-white">Crew notes</h1>
        <p className={`${adminBody} mt-1 max-w-2xl`}>
          Write a note about someone on the crew. It is stamped with the day you publish it, and you read the
          record one quarter at a time.
        </p>
      </div>

      {loadError ? <p className={adminAlertError}>{loadError}</p> : null}

      <section className={`${adminCard} space-y-5`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className={adminLabel}>Crew member</span>
            <select
              className={adminSelect}
              style={adminSelectChevronStyle}
              value={email}
              aria-label="Crew member"
              onChange={(event) => writeQuery({ ...view, email: event.target.value })}
            >
              <option value="">All crew</option>
              {people.map((person) => (
                <option key={person.email} value={person.email.toLowerCase()}>
                  {personLabel(person, people)}
                </option>
              ))}
              {unknownSubject ? <option value={email}>{email}</option> : null}
            </select>
          </label>
          <label>
            <span className={adminLabel}>Jump to quarter</span>
            <select
              className={adminSelect}
              style={adminSelectChevronStyle}
              value={quarter}
              aria-label="Jump to quarter"
              onChange={(event) => writeQuery({ ...view, quarter: event.target.value })}
            >
              {quarterOptions.map((key) => (
                <option key={key} value={key}>
                  {quarterLabel(key)}
                  {key === todayQuarter ? ' · current' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            className={adminBtnGhost}
            disabled={!previousQuarter}
            aria-label="Previous quarter"
            onClick={() => previousQuarter && writeQuery({ ...view, quarter: previousQuarter })}
          >
            Previous
          </button>
          <div className="text-center">
            <h2 className="text-lg font-black uppercase tracking-tight text-white">{quarterLabel(quarter)}</h2>
            <p className={`${adminBody} text-xs`}>
              {quarterRangeLabel(quarter)}
              {notes === null
                ? ''
                : ` · ${visible.length === 1 ? '1 note' : `${visible.length} notes`}`}
            </p>
          </div>
          <button
            type="button"
            className={adminBtnGhost}
            disabled={!nextQuarter}
            aria-label="Next quarter"
            onClick={() => nextQuarter && writeQuery({ ...view, quarter: nextQuarter })}
          >
            Next
          </button>
        </div>

        {quarter !== todayQuarter ? (
          <div className="flex justify-center">
            <button
              type="button"
              className={adminBtnGhost}
              onClick={() => writeQuery({ ...view, quarter: todayQuarter })}
            >
              Back to {quarterLabel(todayQuarter)}
            </button>
          </div>
        ) : null}

        <div>
          <p className={adminLabel}>Filter</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Note type">
            <button
              type="button"
              className={chipClass(category === 'all', 'all')}
              aria-pressed={category === 'all'}
              onClick={() => writeQuery({ ...view, category: 'all' })}
            >
              All
              {counts.all > 0 ? <span className="ml-1.5 tabular-nums">{counts.all}</span> : null}
            </button>
            {CREW_NOTE_CATEGORIES.map((key) => (
              <button
                key={key}
                type="button"
                className={chipClass(category === key, key)}
                aria-pressed={category === key}
                onClick={() => writeQuery({ ...view, category: key })}
              >
                {CREW_NOTE_CATEGORY_LABELS[key]}
                {counts[key] > 0 ? <span className="ml-1.5 tabular-nums">{counts[key]}</span> : null}
              </button>
            ))}
          </div>
        </div>
      </section>

      <form className={`${adminCard} space-y-4`} onSubmit={publish}>
        <div>
          <h2 className="text-sm font-black uppercase tracking-tight text-white">Publish a note</h2>
          <p className={`${adminBody} mt-1 text-xs`}>
            {subject
              ? `About ${subject.name}.`
              : 'Pick who this note is about. The published date files it into that quarter.'}
          </p>
        </div>

        {unknownSubject ? (
          <p className={adminAlertError}>That email is not in the crew directory, so a note cannot be published for them.</p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {email ? null : (
            <label className="sm:col-span-2 lg:col-span-1">
              <span className={adminLabel}>Crew member</span>
              <select
                className={adminSelect}
                style={adminSelectChevronStyle}
                value={draftEmail}
                required
                aria-label="Crew member for this note"
                onChange={(event) => setDraftEmail(event.target.value)}
              >
                <option value="">Choose a crew member</option>
                {people.map((person) => (
                  <option key={person.email} value={person.email.toLowerCase()}>
                    {personLabel(person, people)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span className={adminLabel}>Type</span>
            <select
              id={`${formId}-category`}
              className={adminSelect}
              style={adminSelectChevronStyle}
              value={draftCategory}
              required
              aria-label="Note type"
              onChange={(event) => setDraftCategory(event.target.value as CrewNoteCategory | '')}
            >
              <option value="">Choose a type</option>
              {CREW_NOTE_CATEGORIES.map((key) => (
                <option key={key} value={key}>
                  {CREW_NOTE_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className={adminLabel}>Published</span>
            <AdminDatePicker
              value={draftDate}
              onChange={setDraftDate}
              aria-label="Published date"
              required
            />
            {filedQuarter ? (
              <p className={`${adminBody} mt-1.5 text-xs`}>Publishes into {quarterLabel(filedQuarter)}.</p>
            ) : null}
          </div>
        </div>

        <label className="block">
          <span className={adminLabel}>Note</span>
          <textarea
            className={`${adminInput} min-h-28 resize-y`}
            value={draftBody}
            maxLength={CREW_NOTE_BODY_MAX}
            required
            rows={4}
            placeholder="Write the note…"
            aria-label="Note"
            onChange={(event) => setDraftBody(event.target.value)}
          />
          <span className={`${adminBody} mt-1.5 block text-right text-[10px] font-mono`}>
            {draftBody.trim().length} / {CREW_NOTE_BODY_MAX}
          </span>
        </label>

        {formError ? <p className={adminAlertError}>{formError}</p> : null}

        <div className="flex justify-end">
          <button type="submit" className={adminBtnPrimary} disabled={!canPublish}>
            {publishing ? 'Publishing…' : 'Publish note'}
          </button>
        </div>
      </form>

      {listError ? <p className={adminAlertError}>{listError}</p> : null}

      {notes === null ? (
        loadError ? null : (
          <p className={adminBody}>Loading crew notes…</p>
        )
      ) : visible.length === 0 ? (
        <p className={adminBody}>{emptyCopy(category, quarter, subject?.name)}</p>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.crewEmail} className="space-y-3">
              {email ? null : (
                <button
                  type="button"
                  className="text-left"
                  onClick={() => writeQuery({ ...view, email: group.crewEmail })}
                >
                  <span className="block text-sm font-bold text-white">{group.name}</span>
                  <span className={`${adminBody} text-xs`}>{group.crewEmail}</span>
                </button>
              )}
              <ul className="space-y-3">
                {group.notes.map((note) =>
                  editing?.id === note.id ? (
                    <li key={note.id}>
                      <form className={`${adminCard} space-y-4`} onSubmit={saveEdit}>
                        <div className="grid gap-4 sm:grid-cols-3">
                          <label>
                            <span className={adminLabel}>Crew member</span>
                            <select
                              className={adminSelect}
                              style={adminSelectChevronStyle}
                              value={editing.crewEmail}
                              aria-label="Crew member"
                              onChange={(event) =>
                                setEditing({ ...editing, crewEmail: event.target.value })
                              }
                            >
                              {people.map((person) => (
                                <option key={person.email} value={person.email.toLowerCase()}>
                                  {personLabel(person, people)}
                                </option>
                              ))}
                              {people.some((person) => person.email.toLowerCase() === editing.crewEmail) ? null : (
                                <option value={editing.crewEmail}>{editing.crewEmail}</option>
                              )}
                            </select>
                          </label>
                          <label>
                            <span className={adminLabel}>Type</span>
                            <select
                              className={adminSelect}
                              style={adminSelectChevronStyle}
                              value={editing.category}
                              aria-label="Note type"
                              onChange={(event) =>
                                setEditing({ ...editing, category: event.target.value as CrewNoteCategory })
                              }
                            >
                              {CREW_NOTE_CATEGORIES.map((key) => (
                                <option key={key} value={key}>
                                  {CREW_NOTE_CATEGORY_LABELS[key]}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div>
                            <span className={adminLabel}>Published</span>
                            <AdminDatePicker
                              value={editing.publishedOn}
                              onChange={(publishedOn) => setEditing({ ...editing, publishedOn })}
                              aria-label="Published date"
                            />
                          </div>
                        </div>
                        <label className="block">
                          <span className={adminLabel}>Note</span>
                          <textarea
                            className={`${adminInput} min-h-28 resize-y`}
                            value={editing.body}
                            maxLength={CREW_NOTE_BODY_MAX}
                            required
                            rows={4}
                            aria-label="Note"
                            onChange={(event) => setEditing({ ...editing, body: event.target.value })}
                          />
                        </label>
                        {editError ? <p className={adminAlertError}>{editError}</p> : null}
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            className={adminBtnGhost}
                            disabled={saving}
                            onClick={() => {
                              setEditing(null);
                              setEditError(null);
                            }}
                          >
                            Cancel
                          </button>
                          <button type="submit" className={adminBtnPrimary} disabled={saving || !editing.body.trim()}>
                            {saving ? 'Saving…' : 'Save'}
                          </button>
                        </div>
                      </form>
                    </li>
                  ) : (
                    <li key={note.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider font-mono ${TONE[note.category]}`}
                          >
                            {CREW_NOTE_CATEGORY_LABELS[note.category]}
                          </span>
                          <p className={`${adminBody} text-xs`}>
                            Published {formatPublishedDate(note.publishedOn)}
                            {note.updatedAt !== note.createdAt ? ' · Edited' : ''}
                            {' · '}
                            {note.authorName}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={adminBtnGhost} onClick={() => startEdit(note)}>
                            Edit
                          </button>
                          {confirmDeleteId === note.id ? (
                            <>
                              <button
                                type="button"
                                className={adminBtnGhost}
                                disabled={deletingId === note.id}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                className={adminBtnDanger}
                                disabled={deletingId === note.id}
                                onClick={() => removeNote(note.id)}
                              >
                                {deletingId === note.id ? 'Deleting…' : 'Delete note'}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className={adminBtnGhost}
                              onClick={() => {
                                setEditing(null);
                                setConfirmDeleteId(note.id);
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                      {confirmDeleteId === note.id ? (
                        <p className="mt-3 text-xs text-brand-pink">Delete this note? This cannot be undone.</p>
                      ) : null}
                      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-white">
                        {note.body}
                      </p>
                    </li>
                  )
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function emptyCopy(category: CrewNoteCategory | 'all', quarter: string, name?: string): string {
  const when = quarterLabel(quarter);
  const who = name ? ` for ${name}` : '';
  if (category === 'all') return `No notes${who} in ${when}.`;
  return `No ${CREW_NOTE_CATEGORY_LABELS[category].toLowerCase()} notes${who} in ${when}.`;
}

function groupVisible(
  notes: CrewNote[],
  people: CrewNoteSubject[]
): { crewEmail: string; name: string; notes: CrewNote[] }[] {
  const names = new Map(people.map((person) => [person.email.toLowerCase(), person.name.trim() || person.email]));
  const groups = new Map<string, CrewNote[]>();
  for (const note of notes) {
    const list = groups.get(note.crewEmail) ?? [];
    list.push(note);
    groups.set(note.crewEmail, list);
  }
  return [...groups.entries()]
    .map(([crewEmail, items]) => ({
      crewEmail,
      name: names.get(crewEmail) ?? crewEmail,
      notes: items,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
