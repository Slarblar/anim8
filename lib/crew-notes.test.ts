import { describe, expect, it } from 'vitest';
import {
  categoryCounts,
  formatPublishedDate,
  notesForQuarter,
  parseCrewNoteDraft,
  parseCrewNotePatch,
  parseCrewNotes,
  quarterKeyFromDate,
  quarterKeysForReader,
  quarterLabel,
  quarterRangeLabel,
  shiftQuarter,
  type CrewNote,
} from './crew-notes';

function note(overrides: Partial<CrewNote> & Pick<CrewNote, 'id' | 'publishedOn' | 'category'>): CrewNote {
  const quarterKey = quarterKeyFromDate(overrides.publishedOn)!;
  return {
    crewEmail: 'alex@anim-8studios.com',
    body: 'Noted.',
    quarterKey,
    authorEmail: 'admin@anim-8studios.com',
    authorName: 'Studio Admin',
    createdAt: '2026-12-05T00:00:00.000Z',
    updatedAt: '2026-12-05T00:00:00.000Z',
    ...overrides,
  };
}

describe('crew note quarters', () => {
  it('files a published day into its quarter, including the year boundary', () => {
    expect(quarterKeyFromDate('2026-01-01')).toBe('2026-Q1');
    expect(quarterKeyFromDate('2026-03-31')).toBe('2026-Q1');
    expect(quarterKeyFromDate('2026-04-01')).toBe('2026-Q2');
    expect(quarterKeyFromDate('2026-12-05')).toBe('2026-Q4');
    expect(quarterKeyFromDate('2026-02-31')).toBeNull();
    expect(quarterKeyFromDate('2025-02-29')).toBeNull();
    expect(quarterKeyFromDate('2024-02-29')).toBe('2024-Q1');
  });

  it('walks quarter by quarter across the new year', () => {
    expect(shiftQuarter('2026-Q1', 1)).toBe('2026-Q2');
    expect(shiftQuarter('2026-Q4', 1)).toBe('2027-Q1');
    expect(shiftQuarter('2026-Q1', -1)).toBe('2025-Q4');
    expect(quarterLabel('2026-Q4')).toBe('Q4 2026');
    expect(quarterRangeLabel('2026-Q1')).toBe('Jan–Mar 2026');
    expect(quarterRangeLabel('2026-Q4')).toBe('Oct–Dec 2026');
  });

  it('formats the published day without shifting the calendar date', () => {
    expect(formatPublishedDate('2026-12-05')).toBe('Dec 5, 2026');
  });
});

describe('crew note filters', () => {
  const notes = [
    note({ id: 'a', publishedOn: '2026-11-02', category: 'disciplinary', createdAt: '2026-11-02T00:00:00.000Z' }),
    note({ id: 'b', publishedOn: '2026-12-01', category: 'goals', createdAt: '2026-12-01T00:00:00.000Z' }),
    note({
      id: 'c',
      publishedOn: '2026-10-15',
      category: 'pay',
      crewEmail: 'mina@anim-8studios.com',
      createdAt: '2026-10-15T00:00:00.000Z',
    }),
    note({ id: 'd', publishedOn: '2026-05-01', category: 'goals' }),
  ];

  it('reads one quarter and one type at a time', () => {
    expect(notesForQuarter(notes, { quarterKey: '2026-Q4', category: 'goals' }).map((item) => item.id)).toEqual(['b']);
    expect(
      notesForQuarter(notes, { quarterKey: '2026-Q4', crewEmail: 'Alex@anim-8studios.com' }).map((item) => item.id)
    ).toEqual(['b', 'a']);
    expect(categoryCounts(notesForQuarter(notes, { quarterKey: '2026-Q4' }))).toEqual({
      all: 3,
      general: 0,
      disciplinary: 1,
      goals: 1,
      pay: 1,
    });
  });

  it('offers the current quarter plus any quarter that already has notes', () => {
    expect(
      quarterKeysForReader(notes, { viewed: '2026-Q4', today: '2026-Q4', crewEmail: 'alex@anim-8studios.com' })
    ).toEqual(['2026-Q4', '2026-Q2']);
    expect(quarterKeysForReader([], { viewed: '2026-Q3', today: '2026-Q4' })).toEqual(['2026-Q4', '2026-Q3']);
  });
});

describe('crew note drafts', () => {
  it('requires a person, a type, a real published day, and some text', () => {
    expect(parseCrewNoteDraft({})).toEqual({ ok: false, error: 'Choose a crew member.' });
    expect(
      parseCrewNoteDraft({
        crewEmail: 'Alex@anim-8studios.com',
        category: 'pay',
        body: '  Raised to the next band.\r\n',
        publishedOn: '2026-12-05',
      })
    ).toEqual({
      ok: true,
      value: {
        crewEmail: 'alex@anim-8studios.com',
        category: 'pay',
        body: 'Raised to the next band.',
        publishedOn: '2026-12-05',
      },
    });
    expect(
      parseCrewNoteDraft({
        crewEmail: 'alex@anim-8studios.com',
        category: 'vacation',
        body: 'Out.',
        publishedOn: '2026-12-05',
      })
    ).toEqual({ ok: false, error: 'Choose a note type.' });
    expect(parseCrewNotePatch({ publishedOn: '2026-01-15' })).toEqual({
      ok: true,
      value: { publishedOn: '2026-01-15' },
    });
    expect(parseCrewNotePatch({})).toEqual({ ok: false, error: 'Nothing to update.' });
  });

  it('keeps valid stored notes and drops broken rows', () => {
    const parsed = parseCrewNotes([
      {
        id: 'keep',
        crewEmail: 'Alex@anim-8studios.com',
        category: 'disciplinary',
        body: ' Late to review. ',
        publishedOn: '2026-02-02',
        quarterKey: 'wrong',
        authorEmail: 'Admin@anim-8studios.com',
        authorName: 'Studio Admin',
        createdAt: '2026-02-02T00:00:00.000Z',
        updatedAt: '2026-02-02T00:00:00.000Z',
      },
      { id: 'keep', crewEmail: 'alex@anim-8studios.com', category: 'pay', body: 'duplicate' },
      { id: 'drop', category: 'goals', body: 'missing person' },
      'nope',
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: 'keep',
      crewEmail: 'alex@anim-8studios.com',
      quarterKey: '2026-Q1',
      body: 'Late to review.',
      authorEmail: 'admin@anim-8studios.com',
    });
  });
});
