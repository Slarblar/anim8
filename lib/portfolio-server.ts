import 'server-only'
import { cache } from 'react'
import { unstable_noStore as noStore } from 'next/cache'
import { applyCaseCopies, assemblePortfolio, originalPortfolio, selectedWorkProjects } from './published-portfolio'
import { readWorkBank } from './work-bank-store'

export const getPublicPortfolio = cache(async () => {
  noStore()
  if (!process.env.STORAGE_KV_REST_API_URL && !process.env.KV_REST_API_URL) {
    return { ...originalPortfolio, featured: [] as ReturnType<typeof selectedWorkProjects> }
  }
  try {
    const { pieces, hidden, dismissed, selected, copies } = await readWorkBank()
    const portfolio = assemblePortfolio(pieces, hidden, dismissed)
    return {
      projects: applyCaseCopies(portfolio.projects, copies),
      globe: portfolio.globe,
      featured: applyCaseCopies(selectedWorkProjects(pieces, selected), copies),
    }
  } catch (error) {
    console.error('Could not read public portfolio', error)
    return { projects: originalPortfolio.projects, globe: [], featured: [] as ReturnType<typeof selectedWorkProjects> }
  }
})
