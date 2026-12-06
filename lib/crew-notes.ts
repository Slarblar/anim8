/**
 * Admin notes about crew members. A note is filed on a published calendar day,
 * and that day decides the quarter it is read under (Q1 Jan–Mar … Q4 Oct–Dec).
 */

export const CREW_NOTE_CATEGORIES = ['general', 'disciplinary', 'goals', 'pay'] as const;

export type CrewNoteCategory = (typeof CREW_NOTE_CATEGORIES)[number];

export const CREW_NOTE_CATEGORY_LABELS: Record<CrewNoteCategory, string> = {
  general: 'General',
  disciplinary: 'Disciplinary',
  goals: 'Goals & ambition',
  pay: 'Pay / salary',
};

export const CREW_NOTE_BODY_MAX = 4000;

export type CrewNote = {
  id: string;
  /** Lowercase directory email. */
  crewEmail: string;
  category: CrewNoteCategory;
  body: string;
  /** Calendar day the note was published, YYYY-MM-DD. */
  publishedOn: string;
  /** Derived from publishedOn, e.g. "2026-Q4". */
  quarterKey: string;
  authorEmail: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
};

/** Person row returned with the notes list so the reader can label emails. */
export type CrewNoteSubject = {
  email: string;
  name: string;
  role: string;
  level: string;
  active: boolean;
};

export type CrewNoteDraft = {
  crewEmail: string;
  category: CrewNoteCategory;
  body: string;
  publishedOn: string;
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const QUARTER_RE = /^(\d{4})-Q([1-4])$/;

const QUARTER_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function isCrewNoteCategory(value: unknown): value is CrewNoteCategory {
  return typeof value === 'string' && (CREW_NOTE_CATEGORIES as readonly string[]).includes(value);
}

export function isIsoDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Quarter key for a published calendar day, or null when the day is not a real date. */
export function quarterKeyFromDate(date: string): string | null {
  if (!isIsoDate(date)) return null;
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const quarter = Math.floor((month - 1) / 3) + 1;
  return `${year}-Q${quarter}`;
}

export function isQuarterKey(value: string): boolean {
  return QUARTER_RE.test(value);
}

export function quarterLabel(quarterKey: string): string {
  const match = QUARTER_RE.exec(quarterKey);
  if (!match) return quarterKey;
  return `Q${match[2]} ${match[1]}`;
}

/** "Jan–Mar 2026" for a quarter key. */
export function quarterRangeLabel(quarterKey: string): string | null {
  const match = QUARTER_RE.exec(quarterKey);
  if (!match) return null;
  const year = match[1];
  const start = (Number(match[2]) - 1) * 3;
  return `${QUARTER_MONTHS[start]}–${QUARTER_MONTHS[start + 2]} ${year}`;
}

/** Move a quarter by whole quarters. Negative delta walks backward across years. */
export function shiftQuarter(quarterKey: string, delta: number): string | null {
  const match = QUARTER_RE.exec(quarterKey);
  if (!match || !Number.isInteger(delta)) return null;
  const index = Number(match[1]) * 4 + (Number(match[2]) - 1) + delta;
  if (index < 0) return null;
  const year = Math.floor(index / 4);
  const quarter = (index % 4) + 1;
  return `${year}-Q${quarter}`;
}

export function normalizeNoteBody(body: string): string {
  return body.replace(/\r\n/g, '\n').trim();
}

export function formatPublishedDate(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function compareCrewNotes(a: CrewNote, b: CrewNote): number {
  if (a.publishedOn !== b.publishedOn) return b.publishedOn.localeCompare(a.publishedOn);
  if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
  return b.id.localeCompare(a.id);
}

export function notesForQuarter(
  notes: CrewNote[],
  options: { quarterKey: string; crewEmail?: string; category?: CrewNoteCategory | 'all' }
): CrewNote[] {
  const email = options.crewEmail?.trim().toLowerCase() ?? '';
  const category = options.category ?? 'all';
  return notes
    .filter((note) => note.quarterKey === options.quarterKey)
    .filter((note) => !email || note.crewEmail === email)
    .filter((note) => category === 'all' || note.category === category)
    .sort(compareCrewNotes);
}

export function categoryCounts(notes: CrewNote[]): Record<'all' | CrewNoteCategory, number> {
  const counts = { all: notes.length } as Record<'all' | CrewNoteCategory, number>;
  for (const category of CREW_NOTE_CATEGORIES) counts[category] = 0;
  for (const note of notes) counts[note.category] += 1;
  return counts;
}

/** Quarters the reader can jump to: the open quarter, today, and any quarter that has notes. */
export function quarterKeysForReader(
  notes: CrewNote[],
  options: { crewEmail?: string; viewed: string; today: string }
): string[] {
  const keys = new Set<string>();
  if (isQuarterKey(options.viewed)) keys.add(options.viewed);
  if (isQuarterKey(options.today)) keys.add(options.today);
  const email = options.crewEmail?.trim().toLowerCase() ?? '';
  for (const note of notes) {
    if (email && note.crewEmail !== email) continue;
    if (isQuarterKey(note.quarterKey)) keys.add(note.quarterKey);
  }
  return [...keys].sort((a, b) => b.localeCompare(a));
}

function publishedYearInRange(date: string): boolean {
  const year = Number(date.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

export function parseCrewNoteDraft(
  input: unknown
): { ok: true; value: CrewNoteDraft } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid request body.' };
  const row = input as Record<string, unknown>;
  const crewEmail = typeof row.crewEmail === 'string' ? row.crewEmail.trim().toLowerCase() : '';
  if (!crewEmail || !crewEmail.includes('@')) return { ok: false, error: 'Choose a crew member.' };
  if (!isCrewNoteCategory(row.category)) return { ok: false, error: 'Choose a note type.' };
  if (typeof row.body !== 'string') return { ok: false, error: 'Write a note before publishing.' };
  const body = normalizeNoteBody(row.body);
  if (!body) return { ok: false, error: 'Write a note before publishing.' };
  if (body.length > CREW_NOTE_BODY_MAX) {
    return { ok: false, error: `Notes are limited to ${CREW_NOTE_BODY_MAX} characters.` };
  }
  if (typeof row.publishedOn !== 'string' || !quarterKeyFromDate(row.publishedOn)) {
    return { ok: false, error: 'Choose the date this note is published.' };
  }
  if (!publishedYearInRange(row.publishedOn)) {
    return { ok: false, error: 'Choose a published date between 2000 and 2100.' };
  }
  return { ok: true, value: { crewEmail, category: row.category, body, publishedOn: row.publishedOn } };
}

export function parseCrewNotePatch(
  input: unknown
): { ok: true; value: Partial<CrewNoteDraft> } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid request body.' };
  const row = input as Record<string, unknown>;
  const value: Partial<CrewNoteDraft> = {};

  if ('crewEmail' in row) {
    const crewEmail = typeof row.crewEmail === 'string' ? row.crewEmail.trim().toLowerCase() : '';
    if (!crewEmail || !crewEmail.includes('@')) return { ok: false, error: 'Choose a crew member.' };
    value.crewEmail = crewEmail;
  }
  if ('category' in row) {
    if (!isCrewNoteCategory(row.category)) return { ok: false, error: 'Choose a note type.' };
    value.category = row.category;
  }
  if ('body' in row) {
    if (typeof row.body !== 'string') return { ok: false, error: 'Write a note before publishing.' };
    const body = normalizeNoteBody(row.body);
    if (!body) return { ok: false, error: 'Write a note before publishing.' };
    if (body.length > CREW_NOTE_BODY_MAX) {
      return { ok: false, error: `Notes are limited to ${CREW_NOTE_BODY_MAX} characters.` };
    }
    value.body = body;
  }
  if ('publishedOn' in row) {
    if (typeof row.publishedOn !== 'string' || !quarterKeyFromDate(row.publishedOn)) {
      return { ok: false, error: 'Choose the date this note is published.' };
    }
    if (!publishedYearInRange(row.publishedOn)) {
      return { ok: false, error: 'Choose a published date between 2000 and 2100.' };
    }
    value.publishedOn = row.publishedOn;
  }
  if (Object.keys(value).length === 0) return { ok: false, error: 'Nothing to update.' };
  return { ok: true, value };
}

function parseStoredNote(item: unknown): CrewNote | null {
  if (!item || typeof item !== 'object') return null;
  const row = item as Partial<CrewNote>;
  if (typeof row.id !== 'string' || !row.id.trim()) return null;
  if (typeof row.crewEmail !== 'string' || !row.crewEmail.includes('@')) return null;
  if (!isCrewNoteCategory(row.category)) return null;
  if (typeof row.body !== 'string') return null;
  const body = normalizeNoteBody(row.body);
  if (!body || body.length > CREW_NOTE_BODY_MAX) return null;
  if (typeof row.publishedOn !== 'string') return null;
  const quarterKey = quarterKeyFromDate(row.publishedOn);
  if (!quarterKey) return null;
  if (typeof row.authorEmail !== 'string' || !row.authorEmail.includes('@')) return null;
  const createdAt = typeof row.createdAt === 'string' && row.createdAt ? row.createdAt : row.publishedOn;
  return {
    id: row.id.trim(),
    crewEmail: row.crewEmail.trim().toLowerCase(),
    category: row.category,
    body,
    publishedOn: row.publishedOn,
    quarterKey,
    authorEmail: row.authorEmail.trim().toLowerCase(),
    authorName:
      typeof row.authorName === 'string' && row.authorName.trim()
        ? row.authorName.trim()
        : row.authorEmail.trim().toLowerCase(),
    createdAt,
    updatedAt: typeof row.updatedAt === 'string' && row.updatedAt ? row.updatedAt : createdAt,
  };
}

/** Drop malformed rows and duplicate ids. Quarter is always recomputed from the published day. */
export function parseCrewNotes(raw: unknown): CrewNote[] {
  if (!Array.isArray(raw)) return [];
  const notes: CrewNote[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const note = parseStoredNote(item);
    if (!note || seen.has(note.id)) continue;
    seen.add(note.id);
    notes.push(note);
  }
  return notes;
}
