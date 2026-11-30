import { notFound } from 'next/navigation'
import { media } from '@/lib/studio-content'
import { getPublicPortfolio } from '@/lib/portfolio-server'
import { pageMeta } from '@/components/studio/Shared'
import { CaseStudy } from '@/components/studio/CaseStudy'

type Props = { params: { slug: string } }
async function getProject(slug: string) {
  const { projects } = await getPublicPortfolio()
  return projects.find(project => project.slug === slug) ?? notFound()
}
export async function generateMetadata({ params }: Props) {
  const p = await getProject(params.slug)
  return pageMeta(p.client + ' — ' + p.title + ' | Anim-8', p.introduction, '/work/' + p.slug, media(p.image))
}
export default async function ProjectPage({ params }: Props) {
  const project = await getProject(params.slug)
  return <CaseStudy slug={project.slug} />
}
