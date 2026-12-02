import { describe, expect, it } from 'vitest'
import { applyCaseCopies, assemblePortfolio, originalPortfolio, selectedWorkProjects, validPortfolioParent } from './published-portfolio'
import { DEFAULT_PLACEMENT, normalizeSelectedIds, parseWorkInput, type WorkPiece, type WorkPlacement } from './work-bank'

function piece(id: string, placement?: Partial<WorkPlacement>): WorkPiece {
  return { id, title: 'Work ' + id, client: 'Studio', year: '2026', tags: ['animation'],
    imageUrl: 'https://example.public.blob.vercel-storage.com/frame.webp', gumletUrl: '',
    createdAt: '2026-01-01', updatedAt: '2026-01-01', stat: '',
    ...(placement && { placement: { ...DEFAULT_PLACEMENT, ...placement } }) }
}
describe('Work Bank publishing', () => {
  it('keeps legacy and unpublished pieces out of the public catalog', () => {
    expect(assemblePortfolio([piece('old'),piece('draft',{})], [])).toEqual(originalPortfolio)
  })
  it('hides any number of seeded globe cards without changing the project index', () => {
    const hidden = originalPortfolio.globe.map(p => p.id)
    expect(new Set(hidden).size).toBe(hidden.length)
    expect(assemblePortfolio([],hidden)).toEqual({projects: originalPortfolio.projects, globe: []})
    expect(assemblePortfolio([],hidden.slice(1)).globe).toEqual([originalPortfolio.globe[0]])
  })
  it('publishes a standalone cover and ordered child modules independently of the globe', () => {
    const parent = piece('parent',{ portfolio: 'project',category:'Animation' })
    const still = piece('frame',{ portfolio: 'piece-parent',order:2,globe:true })
    const film = {...piece('film',{ portfolio: 'piece-parent',order:1,format:'portrait' }),gumletUrl:'https://play.gumlet.io/embed/abc123'}
    const catalog = assemblePortfolio([parent,still,film],[])
    expect(catalog.projects[0].modules?.map(m=>m.id)).toEqual(['film','frame'])
    expect(catalog.projects[0].modules?.[0].film).toMatchObject({id:'abc123',portrait:true})
    expect(catalog.globe[0]).toMatchObject({id:'piece-parent', caseSlug:'piece-parent'})
    expect(catalog.globe[1]).toMatchObject({id:'piece-frame', galleryImages:[still.imageUrl], caseSlug:'piece-parent'})
    expect(catalog.globe.some(g=>g.id==='piece-film')).toBe(false)
    const removed = assemblePortfolio([still,film],[])
    expect(removed.projects.some(p=>p.slug==='piece-parent')).toBe(false)
    expect(removed.globe[0]?.caseSlug).toBeUndefined()
  })
  it('publishes a case study with its own page text', () => {
    const study = piece('launch', {
      portfolio: 'project', category: 'Film', description: 'Opening line.',
      role: 'We directed it.', sections: [{ title: 'The cut', text: 'A short essay.' }],
    })
    const page = assemblePortfolio([study], []).projects[0]
    expect(page).toMatchObject({
      slug: 'piece-launch', introduction: 'Opening line.', role: 'We directed it.',
      sections: [{ title: 'The cut', text: 'A short essay.' }],
    })
  })
  it('adds modules to an original case study without mutating its defaults', () => {
    const item = piece('still',{portfolio:'sao-house'})
    expect(assemblePortfolio([item],[]).projects.find(p=>p.slug==='sao-house')?.modules?.length).toBe(1)
    expect(originalPortfolio.projects.find(p=>p.slug==='sao-house')?.modules).toBeUndefined()
    expect(validPortfolioParent('missing',[])).toBe(false)
    expect(validPortfolioParent('piece-self',[piece('self',{portfolio:'project'})],'self')).toBe(false)
  })
  it('lets the CMS replace, hide, and remove a hard-coded globe card', () => {
    const edited = piece('character-universe', { globe: true, description: 'Edited in the bank' })
    const shown = assemblePortfolio([edited], []).globe.filter(card => card.id === 'character-universe' || card.id === 'piece-character-universe')
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ id: 'character-universe', desc: 'Edited in the bank' })
    expect(assemblePortfolio([piece('character-universe', { globe: false })], []).globe.some(card => card.id === 'character-universe')).toBe(false)
    const removed = assemblePortfolio([], [], ['character-universe']).globe
    expect(removed.some(card => card.id === 'character-universe')).toBe(false)
    expect(removed).toHaveLength(originalPortfolio.globe.length - 1)
  })
  it('builds the homepage row from case studies, in the saved order', () => {
    const cards = selectedWorkProjects([
      piece('later', { portfolio: 'sao-house', description: 'Later' }),
      piece('first', { portfolio: 'project' }),
      piece('blank'),
    ], ['missing', 'first', 'later', 'first', 'extra', 'nope'])
    expect(cards.map(card => card.slug)).toEqual(['piece-first', 'sao-house'])
    expect(cards[0]).toMatchObject({ fromBank: true, title: 'Work first' })
    expect(cards[1]).toMatchObject({ title: 'The world before the café.', client: 'Sao House' })
    expect(cards[1].fromBank).toBeUndefined()
    const copied = applyCaseCopies(cards, { 'sao-house': { title: 'A new headline.', introduction: '', role: 'A new role.', sections: [] } })
    expect(copied[1]).toMatchObject({ title: 'A new headline.', role: 'A new role.', introduction: cards[1].introduction })
    const rolled = selectedWorkProjects([
      piece('a', { portfolio: 'sao-house' }),
      piece('b', { portfolio: 'sao-house' }),
    ], ['a', 'b', 'sao-house'])
    expect(rolled.map(card => card.slug)).toEqual(['sao-house'])
    expect(normalizeSelectedIds(['first', 'first', '../no', 'later', 'third', 'fourth', 'fifth', 'sixth', 'seventh'])).toEqual(['first', 'later', 'third', 'fourth', 'fifth', 'sixth'])
    expect(normalizeSelectedIds('nope')).toEqual([])
    expect(selectedWorkProjects([{ ...piece('blank'), imageUrl: '', gumletUrl: '' }], ['blank'])).toEqual([])
  })
  it('validates placement fields and supports requests from older editors', () => {
    expect(parseWorkInput(piece('old'))).not.toHaveProperty('placement')
    expect(parseWorkInput(piece('invalid',{order:-1}))).toHaveProperty('error')
    expect(parseWorkInput(piece('invalid',{portfolio:'../private'}))).toHaveProperty('error')
  })
})
