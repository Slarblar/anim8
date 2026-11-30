import { PublishedGlobe } from '@/components/studio/PublishedGlobe'
import { pageMeta } from '@/components/studio/Shared'
import '../../../page.css'
export const metadata = pageMeta(
  '3D work gallery — Anim-8',
  'An interactive view of the studio portfolio.',
  '/work/explorer'
)
export default function Explorer() {
  return (
    <>
      <div className="s-wrap s-explorer-head">
        <h1>3D work gallery</h1>
        <a className="s-link" href="/work">
          Browse the project index
        </a>
      </div>
      <div className="lp">
        <section id="work">
          <PublishedGlobe />
        </section>
      </div>
    </>
  )
}
