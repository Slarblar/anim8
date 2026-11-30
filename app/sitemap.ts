import type { MetadataRoute } from 'next'
import {
  capabilities,
  notes,

  studioOrigin,
} from '@/lib/studio-content'
import { getPublicPortfolio } from '@/lib/portfolio-server'
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { projects } = await getPublicPortfolio()
  return [
    '/',
    '/work',
    '/studio',
    '/contact',
    '/careers',
    '/privacy',
    ...projects.map((p) => '/work/' + p.slug),
    ...capabilities.map((c) => '/capabilities/' + c.slug),
    ...notes.map((n) => '/studio/notes/' + n.slug),
  ].map((path) => ({ url: studioOrigin + path }))
}
