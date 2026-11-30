'use client'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { usePortfolio } from './PortfolioContext'
import { reelId } from '@/lib/studio-content'
import {
  COOKIE_CONSENT_CHANGED_EVENT,
  getStoredConsent,
} from '@/lib/cookie-consent'
import { clearAttribution, syncMeasurement, track } from './analytics'
import { ProjectCard } from './ProjectCard'

export function Observer() {
  const path = usePathname().replace(/\/$/, '') || '/'
  useEffect(() => {
    let viewed = false
    function view() {
      syncMeasurement()
      if (getStoredConsent()?.choice !== 'all') {
        clearAttribution()
        return
      }
      if (viewed) return
      viewed = true
      const event =
        path.startsWith('/work/') && path !== '/work/explorer'
          ? 'case_study_view'
          : path.startsWith('/capabilities/')
            ? 'capability_landing'
            : 'studio_page_view'
      track(event)
    }
    function click(e: MouseEvent) {
      const link = e.target instanceof Element ? e.target.closest('a') : null
      if (!link) return
      if (
        link.pathname.replace(/\/$/, '') === '/contact' ||
        link.protocol === 'mailto:'
      )
        track('contact_cta', {
          placement:
            link.dataset.placement || link.textContent?.trim() || 'Navigation',
        })
      else if (link.pathname.startsWith('/work/'))
        track('portfolio_engagement', { project_path: link.pathname })
    }
    view()
    window.addEventListener(COOKIE_CONSENT_CHANGED_EVENT, view)
    document.addEventListener('click', click)
    return () => {
      window.removeEventListener(COOKIE_CONSENT_CHANGED_EVENT, view)
      document.removeEventListener('click', click)
    }
  }, [path])
  return null
}
export function Menu() {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && ref.current?.open) {
        ref.current.open = false
        ref.current.querySelector('summary')?.focus()
      }
    }
    function outside(e: PointerEvent) {
      if (
        ref.current?.open &&
        e.target instanceof Node &&
        !ref.current.contains(e.target)
      )
        ref.current.open = false
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', outside)
    }
  }, [])
  return (
    <details className="s-mobile-menu" ref={ref}>
      <summary>
        Menu <span aria-hidden="true">☰</span>
      </summary>
      <nav
        aria-label="Mobile navigation"
        onClick={() => {
          if (ref.current) ref.current.open = false
        }}
      >
        <a href="/work">Work</a>
        <a href="/#services">Capabilities</a>
        <a href="/#partnerships">Partnerships</a>
        <a href="/studio">Studio</a>
        <a href="/contact">Start a project</a>
      </nav>
    </details>
  )
}
export function FilmButton({
  id,
  label,
  title,
  portrait = false,
  children,
}: {
  id: string
  label: string
  title: string
  portrait?: boolean
  children?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  function play() {
    dialog.current?.showModal()
    setOpen(true)
    track(id === reelId ? 'showreel_open' : 'project_film_open', {
      film: title,
    })
  }
  const caption = (
    <>
      <i aria-hidden="true" />
      {label}
    </>
  )
  return (
    <>
      <button
        type="button"
        className={children ? 's-case-cover s-case-play' : 's-play'}
        aria-label={children ? label + ' — ' + title : undefined}
        aria-haspopup="dialog"
        onClick={play}
      >
        {children}
        {children ? <span className="s-play">{caption}</span> : caption}
      </button>
      <dialog
        ref={dialog}
        className={'s-dialog' + (portrait ? ' is-portrait' : '')}
        aria-label={title}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        <div className="s-dialog-head">
          <span>{title}</span>
          <button
            autoFocus
            type="button"
            onClick={() => dialog.current?.close()}
          >
            Close <b aria-hidden="true">×</b>
          </button>
        </div>
        {open && (
          <iframe
            title={title}
            src={`https://play.gumlet.io/embed/${id}?autoplay=true&loop=false&disable_player_controls=false`}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="origin"
          />
        )}
        <a
          className="s-external"
          href={`https://play.gumlet.io/embed/${id}`}
          target="_blank"
          rel="noreferrer"
        >
          Open film in player
        </a>
      </dialog>
    </>
  )
}
export function ProjectIndex() {
  const { projects } = usePortfolio()
  const [category, setCategory] = useState('All work')
  return (
    <>
      <div className="s-filters" aria-label="Filter projects">
        {['All work', 'Design', 'Animation', 'Film'].map((c) => (
          <button
            key={c}
            aria-pressed={c === category}
            onClick={() => {
              setCategory(c)
              track('portfolio_filter', { category: c })
            }}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {
          projects.filter(
            (p) => category === 'All work' || p.category === category
          ).length
        }{' '}
        projects
      </p>
      <div className="s-index-grid">
        {projects
          .filter((p) => category === 'All work' || p.category === category)
          .map((p) => (
            <ProjectCard key={p.slug} project={p} />
          ))}
      </div>
    </>
  )
}
