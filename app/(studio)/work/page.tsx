import { ProjectIndex } from '@/components/studio/Interactive'
import { Eyebrow, Invitation, pageMeta } from '@/components/studio/Shared'
export const metadata = pageMeta(
  'Work — Anim-8',
  'Browse studio projects and credited founder work across design, film and animation.',
  '/work'
)
export default function Work() {
  return (
    <>
      <section className="s-wrap s-block">
        <div className="s-section-head">
          <div>
            <Eyebrow>Portfolio</Eyebrow>
            <h1 className="s-title">
              Work index<span>.</span>
            </h1>
          </div>
          <a className="s-link" href="/work/explorer">
            Explore the 3D gallery
          </a>
        </div>
        <ProjectIndex />
      </section>
      <Invitation />
    </>
  )
}
