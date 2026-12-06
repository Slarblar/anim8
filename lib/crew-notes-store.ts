import 'server-only';

import { getKv } from './kv';
import {
  compareCrewNotes,
  parseCrewNotes,
  quarterKeyFromDate,
  type CrewNote,
  type CrewNoteDraft,
} from './crew-notes';

const KEY = 'crew-notes:v1';
const REVISION = 'crew-notes:revision';

export class CrewNotesConflict extends Error {
  constructor() {
    super('Notes changed while saving. Reload and try again.');
    this.name = 'CrewNotesConflict';
  }
}

// Compare the revision and replace the note list in one Redis operation so
// two admins publishing at the same time cannot drop each other's notes.
const commit = `
if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('INCR', KEYS[2])
return 1`;

async function change<T>(apply: (notes: CrewNote[]) => T): Promise<T> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const [raw, revision] = await getKv().mget<[unknown, number | null]>(KEY, REVISION);
    const notes = parseCrewNotes(raw);
    const result = apply(notes);
    const saved = await getKv().eval(commit, [KEY, REVISION], [String(revision || 0), JSON.stringify(notes)]);
    if (saved) return result;
  }
  throw new CrewNotesConflict();
}

export async function listCrewNotes(): Promise<CrewNote[]> {
  return parseCrewNotes(await getKv().get(KEY)).sort(compareCrewNotes);
}

export async function createCrewNote(
  draft: CrewNoteDraft,
  author: { email: string; name: string }
): Promise<CrewNote> {
  const now = new Date().toISOString();
  const quarterKey = quarterKeyFromDate(draft.publishedOn);
  if (!quarterKey) throw new Error('Choose the date this note is published.');
  const note: CrewNote = {
    id: crypto.randomUUID(),
    crewEmail: draft.crewEmail,
    category: draft.category,
    body: draft.body,
    publishedOn: draft.publishedOn,
    quarterKey,
    authorEmail: author.email.trim().toLowerCase(),
    authorName: author.name.trim() || author.email.trim().toLowerCase(),
    createdAt: now,
    updatedAt: now,
  };
  return change((notes) => {
    notes.push(note);
    return note;
  });
}

export async function updateCrewNote(id: string, patch: Partial<CrewNoteDraft>): Promise<CrewNote | null> {
  return change((notes) => {
    const index = notes.findIndex((note) => note.id === id);
    if (index < 0) return null;
    const current = notes[index];
    const publishedOn = patch.publishedOn ?? current.publishedOn;
    const quarterKey = quarterKeyFromDate(publishedOn);
    if (!quarterKey) throw new Error('Choose the date this note is published.');
    const next: CrewNote = {
      ...current,
      crewEmail: patch.crewEmail ?? current.crewEmail,
      category: patch.category ?? current.category,
      body: patch.body ?? current.body,
      publishedOn,
      quarterKey,
      updatedAt: new Date().toISOString(),
    };
    notes[index] = next;
    return next;
  });
}

export async function deleteCrewNote(id: string): Promise<boolean> {
  return change((notes) => {
    const index = notes.findIndex((note) => note.id === id);
    if (index < 0) return false;
    notes.splice(index, 1);
    return true;
  });
}
