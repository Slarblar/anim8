import { notFound } from 'next/navigation'
import { capabilities, media, projects } from '@/lib/studio-content'
import { Eyebrow, Invitation, pageMeta } from '@/components/studio/Shared'
import { ProjectCard } from '@/components/studio/ProjectCard'
type Props = { params: { slug: string } }
export const dynamicParams = false
export const generateStaticParams = () =>
  capabilities.map(({ slug }) => ({ slug }))
function get(slug: string) {
  return capabilities.find((c) => c.slug === slug) ?? notFound()
}
export function generateMetadata({ params }: Props) {
  const c = get(params.slug)
  return pageMeta(
    c.name + ' — Anim-8',
    c.description,
    '/capabilities/' + c.slug,
    media(projects.find((p) => p.slug === c.work[0])!.image)
  )
}
export default function Capability({ params }: Props) {
  const c = get(params.slug)
  return (
    <>
      <div className="s-wrap s-pagehead">
        <a className="s-back" href="/#services">
          All capabilities
        </a>
        <Eyebrow>Studio capabilities</Eyebrow>
        <h1 className="s-title">
          {c.name}
          <span>.</span>
        </h1>
        <div className="s-case-intro">
          <p>{c.description}</p>
          <ul className="s-plain-list">
            {c.outputs.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </div>
      <section className="s-wrap s-block s-related">
        <h2>
          Selected work<span>.</span>
        </h2>
        <div className="s-index-grid">
          {c.work.map((slug) => (
            <ProjectCard
              key={slug}
              project={projects.find((p) => p.slug === slug)!}
            />
          ))}
        </div>
      </section>
      <Invitation
        heading={'What are you producing?'}
        interest={c.name}
        type={
          c.slug === 'creative-partnerships'
            ? 'Ongoing brand partnership'
            : 'Specialist project'
        }
      />
    </>
  )
}
