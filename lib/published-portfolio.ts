import { GLOBE_PORTFOLIO_ITEMS, type GlobePortfolioItem } from './globe-portfolio-items'
import { projects as originals, type Project } from './studio-content'
import { gumletIdFromUrl, pieceStill, workTagLabel, type WorkPiece } from './work-bank'

export type PublicPortfolio = { projects: Project[]; globe: GlobePortfolioItem[] }
export const originalPortfolio: PublicPortfolio = { projects: originals, globe: GLOBE_PORTFOLIO_ITEMS }

export function projectSlug(id: string) {
  return 'piece-' + id
}

export function assemblePortfolio(records: WorkPiece[], hidden: string[]): PublicPortfolio {
  const selected = records.filter(p => p.placement?.globe || p.placement?.portfolio)
    .sort((a, b) => a.placement!.order - b.placement!.order ||
      (b.createdAt || '').localeCompare(a.createdAt || '') || a.id.localeCompare(b.id))
  const projects = originals.map((project): Project => ({ ...project }))
  const custom: Project[] = []
  const seeded = GLOBE_PORTFOLIO_ITEMS.filter(item => !hidden.includes(item.id))
  const fromBank: GlobePortfolioItem[] = []

  for (const piece of selected) {
    if (piece.placement!.portfolio !== 'project') continue
    const { category, description, format } = piece.placement!
    const id = gumletIdFromUrl(piece.gumletUrl)
    const discipline = piece.tags.map(workTagLabel).join(' · ')
    custom.push({
      fromBank: true, slug: projectSlug(piece.id), title: piece.title, client: piece.client || 'Anim-8',
      category, discipline, role: discipline, introduction: description, image: pieceStill(piece),
      alt: piece.title, films: id ? [{ id, title: piece.title, portrait: format === 'portrait' }] : undefined,
    })
  }
  projects.unshift(...custom)
  const bySlug = new Map(projects.map(p => [p.slug, p]))
  for (const piece of selected) {
    const placement = piece.placement!
    const filmId = gumletIdFromUrl(piece.gumletUrl)
    const image = pieceStill(piece)
    const own = placement.portfolio === 'project'
    const parent = bySlug.get(own ? projectSlug(piece.id) : placement.portfolio)
    if (!own && parent) {
      parent.modules ??= []
      parent.modules.push({ id: piece.id, title: piece.title, description: placement.description, image,
        film: filmId ? { id: filmId, title: piece.title, portrait: placement.format === 'portrait' } : undefined })
    }
    // A standalone project is selected work. The globe checkbox features anything else.
    if (placement.globe || placement.portfolio === 'project') {
      fromBank.push({ id: projectSlug(piece.id), title: piece.title, label: piece.client || 'Anim-8',
        format: placement.format, desc: placement.description, accent: '#7cc142', style: 0,
        globeArt: image, caseSlug: parent?.slug, gumletId: filmId || undefined,
        galleryImages: filmId ? undefined : [image] })
    }
  }
  return { projects, globe: [...fromBank, ...seeded] }
}

export function validPortfolioParent(target: string, records: WorkPiece[], editing?: string) {
  return !target || target === 'project' || originals.some(p => p.slug === target) ||
    records.some(p => p.id !== editing && p.placement?.portfolio === 'project' && projectSlug(p.id) === target)
}
