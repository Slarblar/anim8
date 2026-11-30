'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { t, type Lang } from './translations'

type Copy = (typeof t)[Lang]
import './careers.css'

const APPLY_ROLE_QUERY = {
  designer: 'designer',
  intern: 'designIntern',
  modeler: 'modeler',
  animator: 'animator',
  storyboard: 'conceptArtist',
  video: 'videoEditor',
} as const

function useRolesNavWheelPassthrough(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      window.scrollBy({ top: e.deltaY, left: 0, behavior: 'auto' })
      e.preventDefault()
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref])
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="s-role-block">
      <h3>{label}</h3>
      {children}
    </div>
  )
}

function Items({ items }: { items: readonly string[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function Apply({ role, label }: { role: string; label: string }) {
  return (
    <a className="s-btn" href={`/apply?role=${encodeURIComponent(role)}#field-role`}>
      {label}
    </a>
  )
}

function RoleHead({
  tag,
  title,
  comp,
  badge,
}: {
  tag: string
  title: string
  comp: string
  badge: string
}) {
  return (
    <header className="s-role-head">
      <div>
        <p className="s-kicker">{tag}</p>
        <h2 className="s-role-title">{title}</h2>
        <p className="s-role-comp">{comp}</p>
      </div>
      <p className="s-role-badge">{badge}</p>
    </header>
  )
}

function Pair({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="s-role-pair">
      {left}
      {right}
    </div>
  )
}

function Software({
  label,
  tiers,
}: {
  label: string
  tiers: { name: string; level: 'expert' | 'mid' | 'nice'; tools: string[] }[]
}) {
  return (
    <Block label={label}>
      <div className="s-software">
        {tiers.map((tier) => (
          <div key={tier.name}>
            <p>{tier.name}</p>
            <ul>
              {tier.tools.map((tool) => (
                <li key={tool} data-level={tier.level}>
                  {tool}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Block>
  )
}

function VideoRole({ c }: { c: Copy }) {
  return (
    <section id="video-editor" className="s-wrap s-role">
      <RoleHead tag={c.video.tag} title={c.video.title} comp={c.video.comp} badge={c.video.badge} />
      <div className="s-role-body">
        <Block label={c.video.overview.label}>
          <p>{c.video.overview.body}</p>
        </Block>
        <Pair
          left={
            <Block label={c.video.do.label}>
              <Items items={c.video.do.items} />
            </Block>
          }
          right={
            <Block label={c.video.looking.label}>
              <Items items={c.video.looking.items} />
              <div className="s-role-bonus">
                <h3>{c.video.bonus.label}</h3>
                <Items items={c.video.bonus.items} />
              </div>
            </Block>
          }
        />
      </div>
      <Apply role={APPLY_ROLE_QUERY.video} label={c.roleApply} />
    </section>
  )
}

function DesignerRole({ c }: { c: Copy }) {
  return (
    <section id="designer" className="s-wrap s-role">
      <RoleHead
        tag={c.designer.tag}
        title={c.designer.title}
        comp={c.designer.comp}
        badge={c.designer.badge}
      />
      <div className="s-role-body">
        <Block label={c.designer.overview.label}>
          <p>{c.designer.overview.body}</p>
        </Block>
        <Pair
          left={
            <Block label={c.designer.do.label}>
              <Items items={c.designer.do.items} />
            </Block>
          }
          right={
            <Block label={c.designer.looking.label}>
              <Items items={c.designer.looking.items} />
            </Block>
          }
        />
      </div>
      <Apply role={APPLY_ROLE_QUERY.designer} label={c.roleApply} />
    </section>
  )
}

function InternRole({ c }: { c: Copy }) {
  return (
    <section id="design-intern" className="s-wrap s-role">
      <RoleHead tag={c.intern.tag} title={c.intern.title} comp={c.intern.comp} badge={c.intern.badge} />
      <div className="s-role-body">
        <Block label={c.intern.about.label}>
          <p>{c.intern.about.body}</p>
        </Block>
        <Pair
          left={
            <Block label={c.intern.do.label}>
              <Items items={c.intern.do.items} />
            </Block>
          }
          right={
            <Block label={c.intern.looking.label}>
              <Items items={c.intern.looking.items} />
            </Block>
          }
        />
      </div>
      <Apply role={APPLY_ROLE_QUERY.intern} label={c.roleApply} />
    </section>
  )
}

function ModelerRole({ c }: { c: Copy }) {
  return (
    <section id="3d-modeler" className="s-wrap s-role">
      <RoleHead
        tag={c.modeler.tag}
        title={c.modeler.title}
        comp={c.modeler.comp}
        badge={c.modeler.badge}
      />
      <div className="s-role-body">
        <Block label={c.modeler.overview.label}>
          <p>{c.modeler.overview.body}</p>
        </Block>
        <Pair
          left={
            <Block label={c.modeler.modeling.label}>
              <Items items={c.modeler.modeling.items} />
            </Block>
          }
          right={
            <Block label={c.modeler.materials.label}>
              <Items items={c.modeler.materials.items} />
            </Block>
          }
        />
        <Pair
          left={
            <Block label={c.modeler.pipeline.label}>
              <Items items={c.modeler.pipeline.items} />
            </Block>
          }
          right={
            <Block label={c.modeler.qualifications.label}>
              <Items items={c.modeler.qualifications.items} />
            </Block>
          }
        />
        <Software
          label={c.modeler.software.label}
          tiers={[
            {
              name: c.modeler.software.expertLabel,
              level: 'expert',
              tools: ['Substance Painter', 'Blender / Maya', 'ZBrush', 'Marvelous Designer'],
            },
            {
              name: c.modeler.software.midLabel,
              level: 'mid',
              tools: ['Unreal Engine', 'Photoshop / 2D Tools'],
            },
            {
              name: c.modeler.software.niceLabel,
              level: 'nice',
              tools: ['Substance Designer', 'Houdini', '3ds Max'],
            },
          ]}
        />
        <Block label={c.modeler.portfolio.label}>
          <Items items={c.modeler.portfolio.items} />
        </Block>
      </div>
      <Apply role={APPLY_ROLE_QUERY.modeler} label={c.roleApply} />
    </section>
  )
}

function AnimatorRole({ c }: { c: Copy }) {
  return (
    <section id="senior-animator" className="s-wrap s-role">
      <RoleHead
        tag={c.animator.tag}
        title={c.animator.title}
        comp={c.animator.comp}
        badge={c.animator.badge}
      />
      <div className="s-role-body">
        <Block label={c.animator.overview.label}>
          <p>{c.animator.overview.body}</p>
        </Block>
        <Pair
          left={
            <Block label={c.animator.animation.label}>
              <Items items={c.animator.animation.items} />
            </Block>
          }
          right={
            <Block label={c.animator.pipeline.label}>
              <Items items={c.animator.pipeline.items} />
            </Block>
          }
        />
        <Pair
          left={
            <Block label={c.animator.collaboration.label}>
              <Items items={c.animator.collaboration.items} />
            </Block>
          }
          right={
            <Block label={c.animator.qualifications.label}>
              <Items items={c.animator.qualifications.items} />
            </Block>
          }
        />
        <Software
          label={c.animator.software.label}
          tiers={[
            {
              name: c.animator.software.expertLabel,
              level: 'expert',
              tools: ['Maya / Blender', 'Character Animation', 'Graph Editor / Dope Sheet'],
            },
            {
              name: c.animator.software.midLabel,
              level: 'mid',
              tools: ['Unreal Engine', 'FBX Pipeline', 'Shot Organization'],
            },
            {
              name: c.animator.software.niceLabel,
              level: 'nice',
              tools: ['MotionBuilder', 'Rigging Basics', 'After Effects'],
            },
          ]}
        />
        <Block label={c.animator.portfolio.label}>
          <Items items={c.animator.portfolio.items} />
        </Block>
      </div>
      <Apply role={APPLY_ROLE_QUERY.animator} label={c.roleApply} />
    </section>
  )
}

function StoryboardRole({ c }: { c: Copy }) {
  return (
    <section id="storyboard" className="s-wrap s-role">
      <RoleHead
        tag={c.storyboard.tag}
        title={c.storyboard.title}
        comp={c.storyboard.comp}
        badge={c.storyboard.badge}
      />
      <div className="s-role-body">
        <Block label={c.storyboard.overview.label}>
          <p>{c.storyboard.overview.body}</p>
        </Block>
        <Pair
          left={
            <Block label={c.storyboard.do.label}>
              <Items items={c.storyboard.do.items} />
            </Block>
          }
          right={
            <Block label={c.storyboard.looking.label}>
              <Items items={c.storyboard.looking.items} />
              <div className="s-role-bonus">
                <h3>{c.storyboard.bonus.label}</h3>
                <Items items={c.storyboard.bonus.items} />
              </div>
            </Block>
          }
        />
      </div>
      <Apply role={APPLY_ROLE_QUERY.storyboard} label={c.roleApply} />
    </section>
  )
}

function About({ c, lang }: { c: Copy; lang: Lang }) {
  const vi = lang === 'vn'
  return (
    <section id="about" className="s-wrap s-role s-careers-about">
      <h2>
        {c.about.sectionTitle}
        <span>.</span>
      </h2>
      <div className="s-careers-facts">
        <h3>{c.about.studioInfo.label}</h3>
        <ul>
          {c.about.studioInfo.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
          <li>
            <a
              className="s-link"
              href="https://www.instagram.com/anim8.studios/"
              target="_blank"
              rel="noreferrer"
            >
              {c.about.studioInfo.instagramLabel}
            </a>
          </li>
        </ul>
        <p>{c.about.studioInfo.description}</p>
      </div>

      <h3>{c.about.leadership.label}</h3>
      <div className="s-founders">
        {[
          {
            name: 'Jordan Nguyen',
            file: 'jordannguyen',
            role: vi ? 'Đồng Sáng Lập' : 'Co-founder',
            credit: 'Spacestation Animation · Quarter Machine',
            links: [['Portfolio', 'https://www.jordannguyen.me']],
          },
          {
            name: 'Chris Le',
            file: 'chrisle',
            role: vi ? 'Đồng Sáng Lập' : 'Co-founder',
            credit: 'RTFKT · Nike',
            links: [
              ['Instagram', 'https://www.instagram.com/clegfx/'],
              ['IMDb', 'https://www.imdb.com/name/nm2211997/'],
            ],
          },
        ].map((person) => (
          <article key={person.name}>
            <img
              src={'/images/founders/' + person.file + '.webp'}
              alt={person.name}
              width="180"
              height="180"
            />
            <div>
              <small>{person.role}</small>
              <h3>{person.name}</h3>
              <p>{person.credit}</p>
              {person.links.map(([text, url]) => (
                <a className="s-link" key={url} href={url} target="_blank" rel="noreferrer">
                  {text}
                </a>
              ))}
            </div>
          </article>
        ))}
      </div>

      <h3>{c.about.team.label}</h3>
      <dl className="s-team-list">
        {[
          ['Darren Flowers', vi ? 'Giám Đốc Kỹ Thuật' : 'Technical director', 'Eden Offline · Sakira Mods TikTok'],
          ['Khai Pham', vi ? 'Trưởng Nhóm Dựng Hình' : 'Lead modeler', 'Sparx · Activision'],
          ['Luka Trinh', vi ? 'Giám Đốc Hoạt Hình' : 'Animation supervisor', 'ILM · AAA Senior Animator'],
          ['Keira Duong', vi ? 'Giám Đốc Điều Hành' : 'Chief operating officer', 'Big 4 Advisory · Finance & Growth'],
        ].map(([name, role, credit]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{role}</dd>
            <dd>{credit}</dd>
          </div>
        ))}
      </dl>

      <h3>{c.about.benefits.label}</h3>
      <ul className="s-benefits">
        {c.about.benefits.items.map((benefit) => (
          <li key={benefit.title} data-highlight={benefit.highlight ? 'true' : 'false'}>
            <strong>{benefit.title}</strong>
            <p>{benefit.desc}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function CareersPage() {
  const [lang, setLang] = useState<Lang>('en')
  const [active, setActive] = useState<string>(t.en.rolesNav[0].id)
  const rolesNavScrollRef = useRef<HTMLDivElement>(null)
  const c = t[lang]

  useRolesNavWheelPassthrough(rolesNavScrollRef)

  useEffect(() => {
    const root = document.documentElement
    const previous = root.lang
    root.lang = lang === 'vn' ? 'vi' : 'en'
    return () => {
      root.lang = previous
    }
  }, [lang])

  useEffect(() => {
    const ids = t.en.rolesNav.map((role) => role.id)
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null)
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible?.target.id) setActive(visible.target.id)
      },
      { rootMargin: '-18% 0px -55% 0px', threshold: [0.15, 0.4] }
    )
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="s-careers" lang={lang === 'vn' ? 'vi' : 'en'}>
      <section className="s-wrap s-pagehead">
        <p className="s-kicker">{c.heroLabel}</p>
        <h1 className="s-title">
          {c.heroHeadline[0]}
          <br />
          {c.heroHeadline[1]}
          <span>.</span>
        </h1>
        <dl className="s-careers-meta">
          {c.metaItems.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div>
            <dt>{c.metaInstagram}</dt>
            <dd>
              <a
                className="s-link"
                href="https://www.instagram.com/anim8.studios/"
                target="_blank"
                rel="noreferrer"
              >
                @anim8.studios
              </a>
            </dd>
          </div>
        </dl>
      </section>

      <nav className="s-careers-nav" aria-label={lang === 'vn' ? 'Vị trí' : 'Open roles'}>
        <div className="s-wrap">
          <div ref={rolesNavScrollRef} className="careers-roles-nav-scroll">
            {c.rolesNav.map((role) => (
              <a key={role.id} href={`#${role.id}`} aria-current={active === role.id ? 'true' : undefined}>
                {role.label}
              </a>
            ))}
          </div>
          <div className="s-lang" role="group" aria-label={lang === 'vn' ? 'Ngôn ngữ' : 'Language'}>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
              EN
            </button>
            <button type="button" aria-pressed={lang === 'vn'} onClick={() => setLang('vn')}>
              VN
            </button>
          </div>
        </div>
      </nav>

      <VideoRole c={c} />
      <DesignerRole c={c} />
      <InternRole c={c} />
      <ModelerRole c={c} />
      <AnimatorRole c={c} />
      <StoryboardRole c={c} />
      <About c={c} lang={lang} />

      <section className="s-invite" id="apply">
        <div className="s-wrap">
          <div>
            <p className="s-kicker">{c.cta.label}</p>
            <h2>
              {c.cta.headline[0]}
              <br />
              {c.cta.headline[1]}
              <span>.</span>
            </h2>
            <p className="s-invite-sub">{c.cta.sub}</p>
          </div>
          <div>
            <a className="s-btn dark" href="/apply">
              {c.cta.button}
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
