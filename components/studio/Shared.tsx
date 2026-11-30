import { Metadata } from 'next'
import {
  media,
  notes,
  processSteps,
  serviceOrigin,
  studioEmail,
  studioOrigin,
} from '@/lib/studio-content'
import { Menu, Observer } from './Interactive'
export function pageMeta(
  title: string,
  description: string,
  path: string,
  image = '/studio/media/reel-share.jpg'
): Metadata {
  const canonical = studioOrigin + path,
    card = new URL(image, studioOrigin).href
  return {
    title,
    description,
    keywords: undefined,
    alternates: { canonical },
    openGraph: {
      type: 'website',
      title,
      description,
      url: canonical,
      siteName: 'Anim-8',
      images: [{ url: card, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [card],
    },
  }
}
export function contactHref(type?: string, project?: string) {
  const query = new URLSearchParams()
  if (type) query.set('engagement', type)
  if (project) query.set('interest', project)
  return (
    (serviceOrigin ? '/contact/' : '/contact') +
    (query.size ? '?' + query.toString() : '')
  )
}
export const Logo = () => (
  <a className="s-logo" href="/" aria-label="Anim-8 home">
    <img
      src="/images/logos/anim-8-completewordmark-white-01.svg"
      alt="Anim-8"
      width="239"
      height="50"
    />
  </a>
)
export function Header() {
  return (
    <header className="s-header">
      <div className="s-wrap">
        <Logo />
        <nav aria-label="Main navigation">
          <a href="/work">Work</a>
          <a href="/#services">Capabilities</a>
          <a href="/#partnerships">Partnerships</a>
          <a href="/studio">Studio</a>
        </nav>
        <div className="s-nav-actions">
          <a className="s-nav-cta" href="/contact">
            Start a project
          </a>
          <Menu />
        </div>
      </div>
    </header>
  )
}
export function Footer() {
  return (
    <footer className="s-footer">
      <div className="s-wrap">
        <Logo />
        <div className="s-footlinks">
          <a href="/work">Work</a>
          <a href="/studio">Studio</a>
          <a href={serviceOrigin + '/careers'}>Careers</a>
          <a href={serviceOrigin + '/clients'}>Client portal</a>
          <a href="/privacy">Privacy</a>
        </div>
        <small>© Anim-8</small>
      </div>
    </footer>
  )
}
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="s-site">
      <a href="#main" className="s-skip">
        Skip to content
      </a>
      <Observer />
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </div>
  )
}
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="s-kicker">{children}</p>
}
export function Process() {
  return (
    <section id="process" className="s-block s-wrap s-process">
      <div>
        <Eyebrow>Production process</Eyebrow>
        <h2>
          From brief
          <br />
          to delivery.
        </h2>
      </div>
      <ol>
        {processSteps.map(([name, text], i) => (
          <li key={name}>
            <span>0{i + 1}</span>
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
export function Invitation({
  heading = 'What’s on your production slate?',
  interest,
  type,
}: {
  heading?: string
  interest?: string
  type?: string
}) {
  return (
    <section className="s-invite" id="cta">
      <div className="s-wrap">
        <div>
          <Eyebrow>New business</Eyebrow>
          <h2>{heading}</h2>
        </div>
        <div>
          <a className="s-btn dark" href={contactHref(type, interest)}>
            Start a project
          </a>
          <a className="s-email" href={'mailto:' + studioEmail}>
            {studioEmail}
          </a>
        </div>
      </div>
    </section>
  )
}
export function NoteLinks() {
  return (
    <div className="s-note-links">
      {notes.map((n) => (
        <a href={'/studio/notes/' + n.slug} key={n.slug}>
          <img
            src={media(n.image, 640)}
            alt=""
            width="160"
            height="112"
            loading="lazy"
          />
          <div>
            <small>{n.category}</small>
            <h3>{n.title}</h3>
          </div>
        </a>
      ))}
    </div>
  )
}
