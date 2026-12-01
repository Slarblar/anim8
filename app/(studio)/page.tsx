import {
  capabilities,
  homeDescription,
  projects,
  reelId,
  studioOrigin,
} from '@/lib/studio-content'
import { getPublicPortfolio } from '@/lib/portfolio-server'
import { getCreditLogos } from '@/lib/credit-logos'
import { CreditCarousel } from '@/components/studio/CreditCarousel'
import { Art, ProjectCard } from '@/components/studio/ProjectCard'
import { FilmButton } from '@/components/studio/Interactive'
import '../page.css'
import { ProjectGlobe } from '@/components/studio/ProjectGlobe'
import { OpeningFilm } from '@/components/studio/OpeningFilm'
import { IntroButterflies } from '@/components/studio/IntroButterflies'
import {
  contactHref,
  Eyebrow,
  Invitation,
  NoteLinks,
  pageMeta,
  Process,
} from '@/components/studio/Shared'
export const dynamic = 'force-dynamic'

export const metadata = pageMeta(
  'Anim-8 — Independent creative studio',
  homeDescription,
  '/'
)
export default async function Home() {
  const credits = await getCreditLogos()
  const portfolio = await getPublicPortfolio()
  const selected = portfolio.featured.length ? portfolio.featured : projects.slice(0, 4)
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'Anim-8',
            url: studioOrigin,
            logo:
              studioOrigin + '/images/logos/anim-8-completewordmark-ink.svg',
            description: homeDescription,
            founder: [
              { '@type': 'Person', name: 'Jordan Nguyen' },
              { '@type': 'Person', name: 'Chris Le' },
            ],
          }),
        }}
      />
      <OpeningFilm />
      <section className="s-studio-intro" aria-labelledby="studio-introduction">
        <IntroButterflies />
        <div className="s-wrap">
          <h1 id="studio-introduction">
            Worlds in motion<span>.</span>
          </h1>
          <div>
            <p>
              Anim-8 is an independent creative and IP studio. We partner with
              brands and creators to design, edit, animate, and scale
              culture-first campaigns.
            </p>
            <div className="s-intro-links">
              <a className="s-link" href="#work">
                Explore our work
              </a>
              <FilmButton
                id={reelId}
                label="Our Reel"
                title="Anim-8 in motion"
              />
            </div>
          </div>
        </div>
      </section>
      <div className="s-credits">
        <div className="s-wrap">
          <small>Selected project credits</small>
          <CreditCarousel logos={credits} />
        </div>
      </div>
      <section id="work">
        <div className="s-work s-wrap s-block">
          <div className="s-section-head">
            <div>
              <Eyebrow>Portfolio</Eyebrow>
              <h2>
                Selected work<span>.</span>
              </h2>
            </div>
            <a className="s-link" href="/work">
              All projects
            </a>
          </div>
          <div className="s-featured">
            {selected.map((p) => (
              <ProjectCard key={p.slug} project={p} />
            ))}
          </div>
        </div>
        <ProjectGlobe />
      </section>
      <section className="s-cap-zone" id="services">
        <div className="s-wrap s-block">
          <Eyebrow>Capabilities</Eyebrow>
          <h2>
            Inside production<span>.</span>
          </h2>
          <div className="s-cap-list">
            {capabilities.map((c) => {
              const p = projects.find((x) => x.slug === c.work[0])!
              return (
                <a key={c.slug} href={'/capabilities/' + c.slug}>
                  <div className="s-cap-thumb">
                    <Art name={p.image} alt="" focus={p.focus} sizes="140px" />
                  </div>
                  <div>
                    <h3>{c.name}</h3>
                    <p>{c.summary}</p>
                  </div>
                  <span>Explore</span>
                </a>
              )
            })}
          </div>
        </div>
      </section>
      <section className="s-partners s-wrap s-block" id="partnerships">
        <div>
          <Eyebrow>Creative partnerships</Eyebrow>
          <h2>
            A studio inside
            <br />
            your team<span>.</span>
          </h2>
          <p>
            Bring us in for a single launch, or give a recurring production
            stream a dedicated creative team.
          </p>
        </div>
        <div className="s-paths">
          {[
            [
              'For brands',
              'For an ongoing content slate, we build a shared visual language and plan each release with your in-house team.',
              'Discuss a brand partnership',
              'Ongoing brand partnership',
            ],
            [
              'For agencies',
              'Keep your client relationship and creative direction. We join your workflow for production overflow, specialist shots or an entire campaign.',
              'Discuss agency support',
              'Agency production partnership',
            ],
            [
              'For a specific project',
              'Bring a defined brief, a tricky shot or a character that needs to move. We scope the team and handoff around the deliverable.',
              'Scope a project',
              'Specialist project',
            ],
          ].map(([title, body, label, type]) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
              <a className="s-link" href={contactHref(type)}>
                {label}
              </a>
            </article>
          ))}
        </div>
      </section>
      <div className="s-studio-zone" id="about">
        <section className="s-wrap s-block">
          <Eyebrow>Studio perspective</Eyebrow>
          <div className="s-section-head">
            <div>
              <h2>
                Studio notes<span>.</span>
              </h2>
              <p>
                A drawing becomes a rig. A design becomes a product.
                Co-Founders Jordan Nguyen and Chris Le bring design and
                production to the same table. Our notes look at the decisions
                in-between.
              </p>
            </div>
            <a className="s-link" id="team" href="/studio">
              Meet the team
            </a>
          </div>
          <NoteLinks />
        </section>
      </div>
      <Process />
      <Invitation />
    </>
  )
}
