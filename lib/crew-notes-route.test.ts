import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({
  admin: true,
  notes: null as string | null,
  revision: 0,
  members: [
    {
      email: 'alex@anim-8studios.com',
      name: 'Alex Nguyen',
      role: 'Animator',
      level: 'Mid',
      active: true,
    },
  ],
}));

vi.mock('./kv', () => ({
  getKv: () => ({
    get: async (key: string) => {
      if (key === 'crew-notes:revision') return state.revision;
      if (key === 'crew-notes:v1') return state.notes ? JSON.parse(state.notes) : null;
      return null;
    },
    mget: async () => [state.notes ? JSON.parse(state.notes) : null, state.revision],
    eval: async (_script: string, _keys: string[], args: string[]) => {
      if (String(state.revision) !== args[0]) return 0;
      state.notes = args[1];
      state.revision += 1;
      return 1;
    },
  }),
}));

vi.mock('./auth-guards', () => ({
  requireAdminSession: async () =>
    state.admin ? { email: 'admin@anim-8studios.com', name: 'Studio Admin', admin: true } : null,
}));

vi.mock('./crew-directory', () => ({
  getCrewMember: async (email: string) =>
    state.members.find((member) => member.email === email.trim().toLowerCase()) ?? null,
  listCrewMembers: async () => state.members,
}));

import { DELETE, PATCH } from '../app/api/admin/crew/notes/[id]/route';
import { GET, POST } from '../app/api/admin/crew/notes/route';

beforeEach(() => {
  state.admin = true;
  state.notes = null;
  state.revision = 0;
  state.members = [
    {
      email: 'alex@anim-8studios.com',
      name: 'Alex Nguyen',
      role: 'Animator',
      level: 'Mid',
      active: true,
    },
  ];
});

function post(body: unknown) {
  return POST(
    new NextRequest('https://example.org/api/admin/crew/notes', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    })
  );
}

const draft = {
  crewEmail: 'Alex@anim-8studios.com',
  category: 'goals',
  body: 'Wants to lead a shot by Q2.',
  publishedOn: '2026-02-10',
};

it('rejects notes from anyone who is not an admin', async () => {
  state.admin = false;
  expect((await GET()).status).toBe(401);
  expect((await post(draft)).status).toBe(401);
});

it('publishes a note onto its quarter and keeps a second note beside it', async () => {
  expect((await post({ ...draft, crewEmail: 'missing@anim-8studios.com' })).status).toBe(400);
  expect((await post({ ...draft, body: '   ' })).status).toBe(400);

  const created = await post(draft);
  expect(created.status).toBe(200);
  const first = (await created.json()).note;
  expect(first.quarterKey).toBe('2026-Q1');
  expect(first.authorName).toBe('Studio Admin');
  expect(first.publishedOn).toBe('2026-02-10');

  const second = await post({
    ...draft,
    category: 'pay',
    body: 'Band increase approved.',
    publishedOn: '2026-11-20',
  });
  expect(second.status).toBe(200);

  const listed = await GET();
  const body = await listed.json();
  expect(body.members[0].name).toBe('Alex Nguyen');
  expect(body.notes.map((note: { category: string; quarterKey: string }) => [note.category, note.quarterKey])).toEqual([
    ['pay', '2026-Q4'],
    ['goals', '2026-Q1'],
  ]);

  const saved = await PATCH(
    new NextRequest(`https://example.org/api/admin/crew/notes/${first.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ category: 'disciplinary', publishedOn: '2026-08-01' }),
      headers: { 'content-type': 'application/json' },
    }),
    { params: { id: first.id } }
  );
  expect(saved.status).toBe(200);
  expect((await saved.json()).note).toMatchObject({ category: 'disciplinary', quarterKey: '2026-Q3' });

  const removed = await DELETE(new NextRequest(`https://example.org/api/admin/crew/notes/${first.id}`), {
    params: { id: first.id },
  });
  expect(removed.status).toBe(200);
  const after = await (await GET()).json();
  expect(after.notes).toHaveLength(1);
  expect(after.notes[0].category).toBe('pay');
});
