import { GLOBE_PORTFOLIO_ITEMS, type GlobePortfolioItem } from './globe-portfolio-items'
import { media, projects as originals, type Project } from './studio-content'
import { gumletIdFromUrl, pieceStill, SELECTED_WORK_LIMIT, workTagLabel, type WorkPiece, type WorkPlacement, type WorkTag } from './work-bank'

export type PublicPortfolio = { projects: Project[]; globe: GlobePortfolioItem[] }
export const originalPortfolio: PublicPortfolio = { projects: originals, globe: GLOBE_PORTFOLIO_ITEMS }

export function projectSlug(id: string) {
  return 'piece-' + id
}

const CATALOG_IDS = new Set(GLOBE_PORTFOLIO_ITEMS.map((item) => item.id))

export function isCatalogPieceId(id: string) {
  return CATALOG_IDS.has(id)
}

function catalogCover(item: (typeof GLOBE_PORTFOLIO_ITEMS)[number]) {
  if (item.globeArt) return item.globeArt
  if (item.galleryImages?.[0]) return item.galleryImages[0]
  const project = originals.find((entry) => entry.slug === item.caseSlug)
  return project ? `/studio/media/${project.image}-1280.webp` : ''
}

/** The hard-coded globe, shaped as work-bank records so the CMS can edit it. */
export function catalogWorkPieces(hidden: string[] = []): WorkPiece[] {
  return GLOBE_PORTFOLIO_ITEMS.map((item, order) => {
    const project = originals.find((entry) => entry.slug === item.caseSlug)
    const category: WorkPlacement['category'] =
      project?.category === 'Film' || project?.category === 'Animation' ? project.category : 'Design'
    const tag: WorkTag = category === 'Film' ? 'video' : category === 'Animation' ? 'animation' : 'design'
    return {
      id: item.id,
      title: item.title,
      client: project?.client || item.label,
      year: '',
      imageUrl: catalogCover(item),
      gumletUrl: item.gumletId || '',
      tags: [tag],
      stat: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      placement: {
        globe: !hidden.includes(item.id),
        portfolio: project ? project.slug : '',
        format: item.format,
        category,
        description: item.desc,
        role: '',
        sections: [],
        order,
      },
    }
  })
}

export function missingCatalogPieces(pieces: WorkPiece[], hidden: string[], dismissed: string[]) {
  const present = new Set([...pieces.map((piece) => piece.id), ...dismissed])
  return catalogWorkPieces(hidden).filter((piece) => !present.has(piece.id))
}

function catalogGlobeItem(item: GlobePortfolioItem, piece: WorkPiece): GlobePortfolioItem {
  const placement = piece.placement!
  const filmId = gumletIdFromUrl(piece.gumletUrl) || item.gumletId
  return {
    ...item,
    title: piece.title,
    label: piece.client || item.label,
    format: placement.format,
    desc: placement.description || item.desc,
    globeArt: piece.imageUrl || item.globeArt,
    gumletId: filmId || undefined,
  }
}

export function assemblePortfolio(records: WorkPiece[], hidden: string[], dismissed: string[] = []): PublicPortfolio {
  const selected = records.filter(p => p.placement?.globe || p.placement?.portfolio)
    .sort((a, b) => a.placement!.order - b.placement!.order ||
      (b.createdAt || '').localeCompare(a.createdAt || '') || a.id.localeCompare(b.id))
  const projects = originals.map((project): Project => ({ ...project }))
  const custom: Project[] = []
  const seeded: GlobePortfolioItem[] = []
  const gone = new Set(dismissed)
  for (const item of GLOBE_PORTFOLIO_ITEMS) {
    if (gone.has(item.id)) continue
    const saved = records.find((piece) => piece.id === item.id)
    if (saved) {
      if (saved.placement?.globe) seeded.push(catalogGlobeItem(item, saved))
      continue
    }
    if (!hidden.includes(item.id)) seeded.push(item)
  }
  const fromBank: GlobePortfolioItem[] = []

  for (const piece of selected) {
    if (piece.placement!.portfolio !== 'project') continue
    const { category, description, format, role, sections } = piece.placement!
    const id = gumletIdFromUrl(piece.gumletUrl)
    const discipline = piece.tags.map((tag) => workTagLabel(tag)).join(' · ')
    custom.push({
      fromBank: true, slug: projectSlug(piece.id), title: piece.title, client: piece.client || 'Anim-8',
      category, discipline, role: role || discipline, introduction: description, image: pieceStill(piece),
      alt: piece.title, films: id ? [{ id, title: piece.title, portrait: format === 'portrait' }] : undefined,
      sections: sections?.length ? sections : undefined,
    })
  }
  projects.unshift(...custom)
  const bySlug = new Map(projects.map(p => [p.slug, p]))
  for (const piece of selected) {
    if (CATALOG_IDS.has(piece.id)) continue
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
    // The globe is the full portfolio, not the homepage Selected work row.
    if (placement.globe || placement.portfolio === 'project') {
      fromBank.push({ id: projectSlug(piece.id), title: piece.title, label: piece.client || 'Anim-8',
        format: placement.format, desc: placement.description, accent: '#7cc142', style: 0,
        globeArt: image, caseSlug: parent?.slug, gumletId: filmId || undefined,
        galleryImages: filmId ? undefined : [image] })
    }
  }
  return { projects, globe: [...fromBank, ...seeded] }
}

/** A piece filed under a case study, or a piece that is a case study itself. */
export function caseStudySlugForPiece(piece: WorkPiece): string {
  const portfolio = piece.placement?.portfolio || '';
  return portfolio === 'project' ? projectSlug(piece.id) : portfolio;
}

/** Saved homepage ids may be a case-study slug or an older piece id. */
export function isSelectedWorkId(id: string, records: WorkPiece[]): boolean {
  if (records.some((piece) => piece.id === id)) return true;
  if (originals.some((project) => project.slug === id)) return true;
  return records.some((piece) => piece.placement?.portfolio === 'project' && projectSlug(piece.id) === id);
}

/** Turns the Homepage credits selection into the six case-study cards. */
export function selectedWorkProjects(records: WorkPiece[], ids: string[]): Project[] {
  const projects = assemblePortfolio(records, []).projects;
  const bySlug = new Map(projects.map((project) => [project.slug, project]));
  const byId = new Map(records.map((piece) => [piece.id, piece]));
  const seen = new Set<string>();
  const cards: Project[] = [];
  for (const id of ids) {
    const piece = byId.get(id);
    const project = bySlug.get(id) || (piece ? bySlug.get(caseStudySlugForPiece(piece)) : undefined);
    if (!project?.slug || !project.image || seen.has(project.slug)) continue;
    seen.add(project.slug);
    cards.push(project);
    if (cards.length === SELECTED_WORK_LIMIT) break;
  }
  return cards;
}

export function applyCaseCopies(projects: Project[], copies: Record<string, { title: string; introduction: string; role: string; sections: { title: string; text: string }[] }>): Project[] {
  return projects.map((project) => {
    const copy = copies[project.slug];
    if (!copy) return project;
    return {
      ...project,
      title: copy.title || project.title,
      introduction: copy.introduction || project.introduction,
      role: copy.role || project.role,
      sections: copy.sections.length ? copy.sections : project.sections,
    };
  });
}

export type CaseStudyChoice = {
  id: string;
  title: string;
  client: string;
  discipline: string;
  image: string;
};

/** Case studies the homepage row can feature. Pieces stay in the work bank. */
export function caseStudyChoices(records: WorkPiece[]): CaseStudyChoice[] {
  return assemblePortfolio(records, []).projects
    .filter((project) => project.slug && project.image)
    .map((project) => ({
      id: project.slug,
      title: project.title,
      client: project.client,
      discipline: project.discipline,
      image: media(project.image),
    }));
}

export function validPortfolioParent(target: string, records: WorkPiece[], editing?: string) {
  return !target || target === 'project' || originals.some(p => p.slug === target) ||
    records.some(p => p.id !== editing && p.placement?.portfolio === 'project' && projectSlug(p.id) === target)
}
