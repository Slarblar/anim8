'use client'
import { media, studioOrigin, type Project } from '@/lib/studio-content'
import { ProjectCard } from './ProjectCard'
import { ProjectMedia } from './ProjectMedia'
import { FilmButton } from './Interactive'
import { Eyebrow, Invitation } from './Shared'
import { usePortfolio } from './PortfolioContext'

export function CaseStudy({ slug }: { slug: string }) {
  const { projects } = usePortfolio()
  const p = projects.find(project => project.slug === slug)
  if (!p) return <section className="s-wrap s-block"><h1>Project unavailable</h1><a href="/work">Browse the portfolio</a></section>
  const related: Project[] = [
    ...projects.filter(x => x.slug !== p.slug && x.category === p.category),
    ...projects.filter(x => x.category !== p.category),
  ].slice(0, 2)
  const coverFilm = p.films?.[0]
  return (
    <>
      <section className="s-wrap s-pagehead">
        <a className="s-back" href="/work">
          All projects
        </a>
        <Eyebrow>
          {p.client} / {p.category}
        </Eyebrow>
        <h1 className="s-title">{p.title}</h1>
        <div className="s-case-intro">
          <p>{p.introduction}</p>
          <div>
            <small>Our involvement</small>
            <p>{p.role}</p>
          </div>
        </div>
      </section>
      <div className="s-wrap">
        <ProjectMedia image={p.image} alt={p.alt} focus={p.focus} film={coverFilm}
          title={p.client + ' / ' + (coverFilm?.title || p.title)} eager />
      </div>
      <div className="s-wrap s-case-body">
        {p.sections?.map((s) => (
          <section className="s-essay-row" key={s.title}>
            <h2>{s.title}</h2>
            <p>{s.text}</p>
          </section>
        ))}
        {p.films?.length ? (
          <section className="s-case-films">
            <h2>Screening room</h2>
            <div>
              {p.films.map((f) => (
                <div key={f.id}>
                  <span>{f.title}</span>
                  <FilmButton
                    id={f.id}
                    portrait={f.portrait}
                    label="Watch film"
                    title={p.client + ' / ' + f.title}
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}
        {p.modules?.map(block => (
          <section className="s-work-module" key={block.id}>
            <h2>{block.title}</h2>
            {block.description && <p>{block.description}</p>}
            <ProjectMedia image={block.image} alt={block.title} title={p.client + ' / ' + block.title} film={block.film} />
          </section>
        ))}
        {p.gallery && (
          <section className="s-case-gallery">
            <h2>
              {p.gallery.length > 1 ? 'Production sheets' : 'Behind the work'}
            </h2>
            <div>
              {p.gallery.map((i) => (
                <a
                  href={i.src}
                  key={i.src}
                  aria-label={'Open full image — ' + i.alt}
                >
                  <img
                    src={i.src}
                    loading="lazy"
                    alt={i.alt}
                    width="1920"
                    height="1080"
                  />
                </a>
              ))}
            </div>
          </section>
        )}
        {p.link && (
          <a className="s-link" href={p.link} target="_blank" rel="noreferrer">
            Visit {p.client}
          </a>
        )}
      </div>
      <section className="s-wrap s-block s-related">
        <Eyebrow>From the portfolio</Eyebrow>
        <h2>
          Related work<span>.</span>
        </h2>
        <div className="s-index-grid">
          {related.map((r) => (
            <ProjectCard key={r.slug} project={r} />
          ))}
        </div>
      </section>
      <Invitation
        heading="Have a related brief?"
        interest={p.client + ' / ' + p.title}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'CreativeWork',
            name: p.client + ' — ' + p.title,
            description: p.introduction,
            image: new URL(media(p.image), studioOrigin).href,
            url: studioOrigin + '/work/' + p.slug,
            creditText: p.role,
          }).replace(/</g, '\\u003c'),
        }}
      />
    </>
  )
}
