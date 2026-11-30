import 'server-only'
import { cache } from 'react'
import { unstable_noStore as noStore } from 'next/cache'
import { assemblePortfolio, originalPortfolio } from './published-portfolio'
import { readWorkBank } from './work-bank-store'

export const getPublicPortfolio = cache(async () => {
  noStore()
  if (!process.env.STORAGE_KV_REST_API_URL && !process.env.KV_REST_API_URL) return originalPortfolio
  try {
    const { pieces, hidden, dismissed } = await readWorkBank()
    return assemblePortfolio(pieces, hidden, dismissed)
  } catch (error) {
    console.error('Could not read public portfolio', error)
    return { projects: originalPortfolio.projects, globe: [] }
  }
})
