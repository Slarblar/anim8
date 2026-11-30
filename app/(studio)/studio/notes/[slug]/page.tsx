import { notFound } from 'next/navigation'
import { notes, projects, media } from '@/lib/studio-content'
import { Art } from '@/components/studio/ProjectCard'
import { Eyebrow, Invitation, pageMeta } from '@/components/studio/Shared'
type Props = { params: { slug: string } }
export const dynamicParams = false
export const generateStaticParams = () => notes.map(({ slug }) => ({ slug }))
function get(slug: string) {
  return notes.find((n) => n.slug === slug) ?? notFound()
}
export function generateMetadata({ params }: Props) {
  const n = get(params.slug)
  return pageMeta(
    n.title + ' — Anim-8 studio notes',
    n.paragraphs[0],
    '/studio/notes/' + n.slug,
    media(n.image)
  )
}
export default function Note({ params }: Props) {
  const n = get(params.slug),
    p = projects.find((x) => x.slug === n.project)!
  return (
    <>
      <article className="s-wrap s-pagehead">
        <a className="s-back" href="/studio">
          The studio
        </a>
        <Eyebrow>Studio notes / {n.category}</Eyebrow>
        <h1 className="s-title s-note-title">{n.title}</h1>
        <div className="s-case-cover">
          <Art name={n.image} alt={p.alt} eager sizes="95vw" />
        </div>
        <div className="s-reading">
          {n.paragraphs.map((t) => (
            <p key={t}>{t}</p>
          ))}
          <a className="s-link" href={'/work/' + p.slug}>
            View the {p.client} project
          </a>
        </div>
      </article>
      <Invitation interest={p.client} />
    </>
  )
}
