import 'server-only';

import { customAlphabet } from 'nanoid';
import { getKv } from './kv';
import { validPortfolioParent, isCatalogPieceId, isSelectedWorkId, missingCatalogPieces } from './published-portfolio';
import { isWorkTag, normalizeCaseCopies, normalizeSelectedIds, type CaseCopy, type WorkInput, type WorkPiece, type WorkTagDef, customTagFromLabel, isBuiltinTag } from './work-bank';

const KEY = 'work-bank:pieces';
const REVISION = 'work-bank:revision';
const HIDDEN = 'work-bank:hidden-globe';
const DISMISSED = 'work-bank:catalog-dismissed';
const TAGS = 'work-bank:tags';
const SELECTED = 'work-bank:selected';
const COPIES = 'work-bank:case-copy';
const newId = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 12);

function records(raw: unknown): WorkPiece[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid work bank.');
  return raw.filter((piece): piece is WorkPiece => piece && typeof piece.id === 'string' &&
    typeof piece.title === 'string' && typeof piece.client === 'string' && typeof piece.year === 'string' &&
    typeof piece.imageUrl === 'string' && typeof piece.gumletUrl === 'string' &&
    Array.isArray(piece.tags) && piece.tags.every((tag: unknown) => typeof tag === 'string' && isWorkTag(tag)))
    .map(piece => ({ ...piece, stat: typeof piece.stat === 'string' ? piece.stat : '' }));
}

function tagRecords(raw: unknown): WorkTagDef[] {
  if (!Array.isArray(raw)) return [];
  const tags: WorkTagDef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { id?: unknown; label?: unknown };
    if (typeof row.id !== 'string' || typeof row.label !== 'string' || !isWorkTag(row.id) || isBuiltinTag(row.id)) continue;
    if (tags.some((tag) => tag.id === row.id)) continue;
    tags.push({ id: row.id, label: row.label.replace(/\s+/g, ' ').trim().slice(0, 32) });
  }
  return tags;
}

export async function readWorkBank() {
  const [raw, hidden, dismissed, tagRaw, selectedRaw, copyRaw] = await getKv().pipeline().get(KEY).smembers(HIDDEN).smembers(DISMISSED).get(TAGS).get(SELECTED).get(COPIES).exec<[unknown, string[] | null, string[] | null, unknown, unknown, unknown]>();
  const hiddenList = hidden ?? [];
  const dismissedList = dismissed ?? [];
  let pieces = records(raw);
  if (missingCatalogPieces(pieces, hiddenList, dismissedList).length) {
    pieces = await change((list) => {
      list.push(...missingCatalogPieces(list, hiddenList, dismissedList));
      return list;
    });
  }
  return {
    pieces,
    hidden: hiddenList,
    dismissed: dismissedList,
    tags: tagRecords(tagRaw),
    selected: normalizeSelectedIds(selectedRaw).filter((id) => isSelectedWorkId(id, pieces)),
    copies: normalizeCaseCopies(copyRaw),
  };
}

export async function saveSelectedWork(raw: unknown): Promise<string[]> {
  const { pieces } = await readWorkBank();
  const selected = normalizeSelectedIds(raw).filter((id) => isSelectedWorkId(id, pieces));
  await getKv().set(SELECTED, selected);
  return selected;
}

export async function saveCaseCopy(slug: string, raw: unknown): Promise<CaseCopy> {
  const copy = normalizeCaseCopies({ [slug]: raw })[slug];
  if (!copy) throw new Error('Add a headline or some page text.');
  const copies = normalizeCaseCopies(await getKv().get(COPIES));
  copies[slug] = copy;
  await getKv().set(COPIES, copies);
  return copy;
}

export async function addWorkTag(label: string): Promise<WorkTagDef | { error: string }> {
  const parsed = customTagFromLabel(label);
  if ('error' in parsed) return parsed;
  if (isBuiltinTag(parsed.id)) return parsed;
  const current = tagRecords(await getKv().get(TAGS));
  const existing = current.find((tag) => tag.id === parsed.id);
  if (existing) return existing;
  await getKv().set(TAGS, [...current, parsed]);
  return parsed;
}

export async function setOriginalGlobeVisible(id: string, visible: boolean) {
  if (visible) await getKv().srem(HIDDEN, id);
  else await getKv().sadd(HIDDEN, id);
}

export async function listWorkPieces(): Promise<WorkPiece[]> {
  try {
    const { pieces } = await readWorkBank();
    return [...pieces].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    console.error('Work bank read failed', err);
    return [];
  }
}

export class WorkBankConflict extends Error {}

// Compare the revision and replace the legacy JSON array in one Redis operation.
// Independent edits retry from the newest snapshot without overwriting one another.
const commit = `
if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('INCR', KEYS[2])
return 1`;

async function change<T>(apply: (pieces: WorkPiece[]) => T): Promise<T> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const [raw, revision] = await getKv().mget<[unknown, number | null]>(KEY, REVISION);
    const pieces = records(raw);
    const result = apply(pieces);
    if (await getKv().eval(commit, [KEY, REVISION], [String(revision || 0), JSON.stringify(pieces)])) return result;
  }
  throw new WorkBankConflict('The bank changed during this save. Reload and try again.');
}

function checkParent(input: WorkInput, pieces: WorkPiece[], editing?: string) {
  if (input.placement && !validPortfolioParent(input.placement.portfolio, pieces, editing)) {
    throw new WorkBankConflict('That project is no longer published. Choose another portfolio placement.');
  }
}

export async function createWorkPiece(input: WorkInput) {
  const now = new Date().toISOString();
  const piece: WorkPiece = { ...input, id: newId(), createdAt: now, updatedAt: now };
  return change(pieces => {
    checkParent(input, pieces);
    pieces.unshift(piece);
    return piece;
  });
}

export async function updateWorkPiece(id: string, input: WorkInput, expected?: string) {
  return change(pieces => {
    const index = pieces.findIndex(p => p.id === id);
    if (index < 0) return null;
    if (expected && pieces[index].updatedAt !== expected) throw new WorkBankConflict('This piece has a newer edit. Reload before saving.');
    checkParent(input, pieces, id);
    const next = { ...pieces[index], ...input, updatedAt: new Date().toISOString() };
    pieces[index] = next;
    return next;
  });
}

export async function deleteWorkPiece(id: string, expected?: string) {
  const removed = await change(pieces => {
    const index = pieces.findIndex(p => p.id === id);
    if (index < 0) return false;
    if (expected && pieces[index].updatedAt !== expected) throw new WorkBankConflict('This piece has a newer edit. Reload before deleting.');
    pieces.splice(index, 1);
    return true;
  });
  if (removed && isCatalogPieceId(id)) await getKv().sadd(DISMISSED, id);
  return removed;
}
