import { Inquiry } from '@/components/studio/Inquiry'
import { Eyebrow, pageMeta } from '@/components/studio/Shared'
import { serviceOrigin, studioEmail } from '@/lib/studio-content'
export const metadata = pageMeta(
  'Start a project — Anim-8',
  'Contact Anim-8 about a creative project, agency production support or an ongoing partnership.',
  '/contact'
)
export default function Contact() {
  return (
    <section className="s-wrap s-block s-contact">
      <div>
        <Eyebrow>New business</Eyebrow>
        <h1 className="s-title">
          Send us
          <br />
          the brief<span>.</span>
        </h1>
        <p>
          Tell us what you’re working on. A rough outline is enough to start.
        </p>
        <a className="s-link" href={'mailto:' + studioEmail}>
          {studioEmail}
        </a>
        <div className="s-portal">
          <small>Existing clients</small>
          <a href={serviceOrigin + '/clients'}>
            Use the guided brief builder in your portal
          </a>
        </div>
      </div>
      <Inquiry />
    </section>
  )
}
