import { media, type ProjectModule } from '@/lib/studio-content'
import { Art } from './ProjectCard'
import { FilmButton } from './Interactive'

export function ProjectMedia({ image, alt, film, title, focus, eager = false }: {
  image: string; alt: string; title: string; film?: ProjectModule['film']; focus?: string; eager?: boolean
}) {
  const artwork = <Art name={image} focus={focus} alt={alt} sizes="95vw" eager={eager} />
  if (!film) return <div className="s-case-cover s-case-still"><a href={media(image)} aria-label={'Open full image — ' + alt}>{artwork}</a></div>
  return (
    <FilmButton id={film.id} portrait={film.portrait} title={title} label="Play clip">
      <span aria-hidden="true" className="s-case-backdrop" style={{ backgroundImage: 'url("' + media(image, 640) + '")' }} />
      {artwork}
    </FilmButton>
  )
}
