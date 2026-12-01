import 'server-only'
import { cache } from 'react'
import { unstable_noStore as noStore } from 'next/cache'
import { assemblePortfolio, originalPortfolio, selectedWorkProjects } from './published-portfolio'
import { readWorkBank } from './work-bank-store'

export const getPublicPortfolio = cache(async () => {
  noStore()
  if (!process.env.STORAGE_KV_REST_API_URL && !process.env.KV_REST_API_URL) {
    return { ...originalPortfolio, featured: [] as ReturnType<typeof selectedWorkProjects> }
  }
  try {
    const { pieces, hidden, dismissed, selected } = await readWorkBank()
    return { ...assemblePortfolio(pieces, hidden, dismissed), featured: selectedWorkProjects(pieces, selected) }
  } catch (error) {
    console.error('Could not read public portfolio', error)
    return { projects: originalPortfolio.projects, globe: [], featured: [] as ReturnType<typeof selectedWorkProjects> }
  }
})
