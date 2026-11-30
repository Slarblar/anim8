'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { GlobePortfolioItem } from '@/lib/globe-portfolio-items'
import { usePortfolio } from './PortfolioContext'
import { track } from './analytics'
const Scene = dynamic(() => import('./GlobeScene'), { ssr: false })
const ordinal = (index: number) => String(index + 1).padStart(2, '0')

function PieceDetails({
  piece,
  close,
}: {
  piece: GlobePortfolioItem
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [sheet, setSheet] = useState(0)
  const prints = piece.galleryImages
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={piece.title}
      className={
        's-dialog s-globe-dialog' +
        (piece.format === 'portrait' && piece.gumletId ? ' is-portrait' : '')
      }
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close()
      }}
    >
      <div className="s-dialog-head">
        <span>{piece.label}</span>
        <button autoFocus type="button" onClick={() => dialog.current?.close()}>
          Close <b aria-hidden="true">×</b>
        </button>
      </div>
      {piece.gumletId ? (
        <iframe
          title={piece.title}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
          src={
            'https://play.gumlet.io/embed/' +
            piece.gumletId +
            '?' +
            (piece.gumletEmbedQuery ||
              'autoplay=true&loop=false&disable_player_controls=false')
          }
        />
      ) : prints?.length ? (
        <div className="s-globe-prints">
          <img
            src={prints[sheet]}
            alt={piece.label + ' packaging sheet ' + (sheet + 1)}
          />
          <div className="s-globe-browse">
            <button
              type="button"
              aria-label="Previous image"
              onClick={() =>
                setSheet((sheet + prints.length - 1) % prints.length)
              }
            >
              Prev
            </button>
            <span aria-live="polite">
              {ordinal(sheet)} / {prints.length}
            </span>
            <button
              type="button"
              aria-label="Next image"
              onClick={() => setSheet((sheet + 1) % prints.length)}
            >
              Next
            </button>
          </div>
        </div>
      ) : piece.globeArt ? (
        <img
          className="s-globe-detail-art"
          src={piece.globeArt}
          alt={piece.title}
        />
      ) : null}
      <div className="s-globe-detail-copy">
        <h3>{piece.title}</h3>
        <p>{piece.desc}</p>
        {piece.caseSlug && (
          <a className="s-link" href={'/work/' + piece.caseSlug}>
            View case study
          </a>
        )}
        {piece.gumletId && (
          <a
            className="s-link"
            href={'https://play.gumlet.io/embed/' + piece.gumletId}
            target="_blank"
            rel="noreferrer"
          >
            Open film in player
          </a>
        )}
      </div>
    </dialog>
  )
}

export function ProjectGlobe() {
  const { globe: pieces } = usePortfolio()
  const host = useRef<HTMLDivElement>(null)
  const [nearby, setNearby] = useState(false)
  const [opened, setOpened] = useState<GlobePortfolioItem | null>(null)
  useEffect(() => {
    const el = host.current
    if (!el || !pieces.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNearby(true)
          observer.disconnect()
        }
      },
      { rootMargin: '650px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [pieces.length])
  if (!pieces.length) return null
  return (
    <div
      id="work-globe"
      ref={host}
      className="s-original-globe"
      role="region"
      aria-label="Interactive portfolio globe"
    >
      <div className="lp s-original-scene">{nearby && <Scene pairedOpening items={pieces} />}</div>
      <details className="s-globe-directory">
        <summary>Browse all {pieces.length} pieces</summary>
        <ul>
          {pieces.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => {
                  track('portfolio_engagement', {
                    project: p.title,
                    placement: 'globe_index',
                  })
                  setOpened(p)
                }}
              >
                {p.label} <span> / </span> {p.title}
              </button>
            </li>
          ))}
        </ul>
      </details>
      {opened && <PieceDetails piece={opened} close={() => setOpened(null)} />}
    </div>
  )
}
