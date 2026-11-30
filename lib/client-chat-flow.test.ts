import { expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { ConversationDraft } from './conversational-brief-store';

const rows = vi.hoisted(() => new Map<string,ConversationDraft>());
const model = vi.hoisted(() => vi.fn());
vi.mock('./brief-builder', () => ({ anthropicJson:model, SONNET_MODEL:'test-model' }));
vi.mock('./client-registry', () => ({
  getClientBySlug:async(slug:string) => ({slug,displayName:'Test studio',engagement:'new',filters:[]}),
  getClientPortalRedirect:async() => null,
}));
vi.mock('./conversational-brief-store', async importOriginal => {
  const store=await importOriginal<typeof import('./conversational-brief-store')>();
  return {...store,
    createConversationDraft:async(slug:string) => {
      const d=store.createDraftState(slug);rows.set(slug+d.id,d);return d;
    },
    getConversationDraft:async(slug:string,id:string) => rows.get(slug+id) ?? null,
    updateConversationDraft:async(slug:string,id:string,fn:(d:ConversationDraft)=>ConversationDraft) => {
      const d=rows.get(slug+id);if(!d)throw Error('Draft not found.');
      const next=fn(structuredClone(d));rows.set(slug+id,next);return next;
    },
  };
});
import { GET,POST } from '../app/api/clients/[slug]/conversation/route';
it('turns an exploratory chat and a correction into the client’s saved draft, then approves the reviewed version',async()=>{
  const slug='clientone', params={slug}, url='https://example.test/api/clients/clientone/conversation';
  const {draft} = await (await GET(new NextRequest(url),{params})).json();
  const act=async(body:Record<string,unknown>)=>{
    const res=await POST(new NextRequest(url,{method:'POST',body:JSON.stringify({draftId:draft.id,operationId:crypto.randomUUID(),...body})}),{params});
    expect(res.status).toBe(200);return res.json();
  };
  const field=(value:unknown)=>({value,provenance:'client_statement',resolution:'stated'});
  model.mockResolvedValueOnce({reply:'Who should these reach?',readyForReview:false,patchJson:JSON.stringify({objective:field('Introduce our product'),deliverables:[{action:'add',title:field('Launch reels'),quantity:field(2)}]})});
  const first=await act({action:'message',text:'We want two reels to introduce our product.'});
  const deliverable=first.draft.brief.deliverables[0];
  model.mockResolvedValueOnce({reply:'I’ve updated the plan to one reel for first-time customers.',readyForReview:true,patchJson:JSON.stringify({deliverables:[{action:'update',targetId:deliverable.id,quantity:field(1)}]})});
  const second=await act({action:'message',text:'First-time customers, and make it one reel instead.'});
  expect(second.draft.messages).toHaveLength(4);
  const context=JSON.parse(model.mock.calls[1][0].user);
  expect(context.recentConversation.map((m:{role:string})=>m.role)).toEqual(['client','assistant','client']);
  expect(second.draft.brief.deliverables).toHaveLength(1);
  expect(second.draft.brief.deliverables[0].quantity.value).toBe(1);
  expect(second.draft.sync.status).toBe('idle');
  const approved=await act({action:'approve',expectedVersion:second.draft.brief.version});
  expect(approved.draft.approvedVersion).toBe(second.draft.brief.version);
  const read=await GET(new NextRequest(url+'?draftId='+draft.id),{params:{slug:'anotherclient'}});
  expect(read.status).toBe(404);
});
