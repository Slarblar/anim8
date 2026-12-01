import { media, type Project } from '@/lib/studio-content'
export function Art({
  name,
  alt,
  focus,
  sizes = '(max-width: 760px) 94vw, 55vw',
  eager = false,
}: {
  name: string
  alt: string
  focus?: string
  sizes?: string
  eager?: boolean
}) {
  return (
    <img
      src={media(name)}
      srcSet={media(name) === name ? undefined : `${media(name, 640)} 640w, ${media(name)} 1280w`}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      style={{ objectPosition: focus }}
      width="1280"
      height="720"
    />
  )
}
export function ProjectCard({ project: p }: { project: Project }) {
  return (
    <article className={'s-project s-project-' + p.slug}>
      <a
        href={p.slug ? '/work/' + p.slug : '/work'}
        aria-label={`${p.client} — ${p.title} View project`}
      >
        <div className="s-project-art">
          <Art name={p.image} alt={p.alt} focus={p.focus} />
        </div>
        <div className="s-project-caption">
          <div>
            <small>{p.fromBank ? p.client + ' / ' : ''}{p.discipline}</small>
            <h3>{p.fromBank ? p.title : p.client}</h3>
          </div>
          <span className="s-view">View project</span>
        </div>
      </a>
      <p>{p.role}</p>
    </article>
  )
}
