import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({ rows: new Map<string,string>(), admin:true }));
vi.mock('./auth-guards', () => ({requireAdminSession:async () => state.admin ? {email:'admin@example.org'} : null}));
vi.mock('next/cache', () => ({unstable_noStore:()=>{}}));
vi.mock('./kv', () => ({getKv:()=>({
  get: async (key:string) => JSON.parse(state.rows.get(key) ?? 'null'),
  eval: async (_script:string, [key]:string[], args:string[]) => {
    const raw = state.rows.get(key);
    if (!args.length) return raw ? 'raw:'+raw : null;
    if (raw !== args[0]) return 0;
    state.rows.set(key,args[1]); return 1;
  },
})}));
import { PATCH } from '../app/api/admin/clients/[slug]/route';
import { getClientBySlug } from './client-registry';
const link={label:'Launch film',url:'https://f.io/launch'};
async function change(links:unknown,previous:unknown) {
  const request=new NextRequest('https://example.org/api/admin/clients/a',{method:'PATCH',body:JSON.stringify({action:'setFrameReviewLinks',links,previous})});
  return PATCH(request,{params:{slug:'a'}});
}
beforeEach(()=>{
  state.rows.clear();state.admin=true;
  for(const slug of ['a','b'])state.rows.set('client-portal:'+slug, JSON.stringify({slug,active:true,filters:[],displayName:slug}));
});
it('publishes, edits and removes named links only on the selected client, including older records',async()=>{
  expect((await change([link],[])).status).toBe(200);
  expect((await getClientBySlug('a'))?.frameReviewLinks).toEqual([link]);
  expect((await getClientBySlug('b'))?.frameReviewLinks).toBeUndefined();
  const renamed={...link,label:'Director’s cut'};
  expect((await change([renamed],[link])).status).toBe(200);
  expect((await change([],[])).ok).toBe(false);
  expect((await getClientBySlug('a'))?.frameReviewLinks).toEqual([renamed]);
  expect((await change([],[renamed])).status).toBe(200);
  expect((await getClientBySlug('a'))?.frameReviewLinks).toEqual([]);
});
it('turns final-link sharing on and off for one client', async () => {
  const enable = new NextRequest('https://example.org/api/admin/clients/a', {
    method: 'PATCH',
    body: JSON.stringify({ action: 'setShareFinalLinks', shareFinalLinks: true }),
  });
  expect((await PATCH(enable, { params: { slug: 'a' } })).status).toBe(200);
  expect((await getClientBySlug('a'))?.shareFinalLinks).toBe(true);
  expect((await getClientBySlug('b'))?.shareFinalLinks).toBeUndefined();

  const disable = new NextRequest('https://example.org/api/admin/clients/a', {
    method: 'PATCH',
    body: JSON.stringify({ action: 'setShareFinalLinks', shareFinalLinks: false }),
  });
  expect((await PATCH(disable, { params: { slug: 'a' } })).status).toBe(200);
  expect((await getClientBySlug('a'))?.shareFinalLinks).toBe(false);

  const missing = new NextRequest('https://example.org/api/admin/clients/a', {
    method: 'PATCH',
    body: JSON.stringify({ action: 'setShareFinalLinks' }),
  });
  expect((await PATCH(missing, { params: { slug: 'a' } })).status).toBe(400);
});
it('requires an admin session and rejects invalid link destinations',async()=>{
  state.admin=false;
  expect((await change([link],[])).status).toBe(401);
  state.admin=true;
  expect((await change([{...link,url:'https://unrelated.example/film'}],[])).status).toBe(400);
  expect((await getClientBySlug('a'))?.frameReviewLinks).toBeUndefined();
});
