import {
  Eyebrow,
  Invitation,
  NoteLinks,
  pageMeta,
  Process,
} from '@/components/studio/Shared'
import { serviceOrigin } from '@/lib/studio-content'
export const metadata = pageMeta(
  'The studio — Anim-8',
  'Meet Anim-8 co-founders Jordan Nguyen and Chris Le, the production team and the creative thinking behind our projects.',
  '/studio'
)
export default function Studio() {
  return (
    <>
      <section className="s-wrap s-pagehead">
        <Eyebrow>Anim-8 studio</Eyebrow>
        <h1 className="s-title">
          People behind
          <br />
          the frames<span>.</span>
        </h1>
        <p className="s-lede">
          Anim-8 brings creative direction, design and production to the same
          table. Co-founders Jordan Nguyen and Chris Le lead a multidisciplinary
          team spanning design, technical direction, modeling and animation.
        </p>
      </section>
      <section className="s-wrap s-people">
        <h2>Co-founders</h2>
        <div className="s-founders">
          {[
            {
              name: 'Jordan Nguyen',
              file: 'jordannguyen',
              credit: 'Spacestation Animation · Quarter Machine',
              links: [['Personal portfolio', 'https://www.jordannguyen.me']],
            },
            {
              name: 'Chris Le',
              file: 'chrisle',
              credit: 'RTFKT · Nike',
              links: [
                ['Instagram', 'https://www.instagram.com/clegfx/'],
                ['IMDb', 'https://www.imdb.com/name/nm2211997/'],
              ],
            },
          ].map((f) => (
            <article key={f.name}>
              <img
                src={'/images/founders/' + f.file + '.webp'}
                alt={f.name + '’s studio avatar'}
                loading="lazy"
                width="180"
                height="180"
              />
              <div>
                <small>Co-founder</small>
                <h3>{f.name}</h3>
                <p>{f.credit}</p>
                {f.links.map(([text, url]) => (
                  <a
                    className="s-link"
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {text}
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>
        <h2>Production team</h2>
        <dl className="s-team-list">
          {[
            [
              'Darren Flowers',
              'Technical director',
              'Eden Offline · Sakira Mods TikTok',
            ],
            ['Khai Pham', 'Lead modeler', 'Sparx · Activision'],
            ['Luka Trinh', 'Animation supervisor', 'ILM · AAA Senior Animator'],
            [
              'Keira Duong',
              'Chief operating officer',
              'Big 4 Advisory · Finance & Growth',
            ],
          ].map(([n, r, c]) => (
            <div key={n}>
              <dt>{n}</dt>
              <dd>{r}</dd>
              <dd>{c}</dd>
            </div>
          ))}
        </dl>
        <a className="s-link" href={serviceOrigin + '/careers'}>
          Careers at Anim-8
        </a>
      </section>
      <div className="s-studio-zone">
        <section className="s-block s-wrap">
          <Eyebrow>Production insights</Eyebrow>
          <h2>
            Studio notes<span>.</span>
          </h2>
          <NoteLinks />
        </section>
      </div>
      <Process />
      <Invitation />
    </>
  )
}
