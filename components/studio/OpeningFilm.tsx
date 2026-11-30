'use client'

import { useEffect, useRef, useState } from 'react'
import { track } from './analytics'

const directory = '/studio/media/opening-'

export function OpeningFilm() {
  const video = useRef<HTMLVideoElement>(null)
  const toggle = useRef<() => void>()
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [showFrame, setShowFrame] = useState(false)

  useEffect(() => {
    const player = video.current
    if (!player) return

    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const portrait = matchMedia(
      '(max-width: 760px) and (orientation: portrait)'
    )
    const connection = (
      navigator as Navigator & {
        connection?: EventTarget & { saveData?: boolean }
      }
    ).connection
    let choice: boolean | undefined
    let inView = false
    let source = ''
    let revision = 0
    let format = player.canPlayType('video/webm; codecs="vp9"') ? 'webm' : 'mp4'

    function sync() {
      if (!player) return
      const version = ++revision
      const file =
        directory + (portrait.matches ? 'portrait' : 'wide') + '.' + format
      const enabled = choice ?? !(reduced.matches || connection?.saveData)
      const shouldPlay =
        enabled &&
        inView &&
        !document.hidden &&
        !document.querySelector('dialog[open]')
      if (file !== source && source) {
        player.pause()
        player.removeAttribute('src')
        player.load()
        source = ''
        setShowFrame(false)
      }
      if (!shouldPlay) {
        player.pause()
        return
      }
      if (!source) {
        source = file
        player.src = file
      }
      player.muted = true
      void player.play().catch(() => {
        // An interrupted request can be superseded by a resize, pause or tab change.
        if (revision === version) setPlaying(false)
      })
    }

    function updatePreference() {
      choice = undefined
      sync()
    }
    function fallback() {
      if (format === 'webm') {
        format = 'mp4'
        sync()
      } else {
        setReady(false)
        setShowFrame(false)
      }
    }
    toggle.current = () => {
      choice = player.paused
      track('showreel_motion', { action: choice ? 'play' : 'pause' })
      sync()
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      sync()
    })
    observer.observe(player)
    setReady(true)
    portrait.addEventListener('change', sync)
    reduced.addEventListener('change', updatePreference)
    connection?.addEventListener('change', updatePreference)
    document.addEventListener('visibilitychange', sync)
    document.addEventListener('toggle', sync, true)
    player.addEventListener('error', fallback)
    return () => {
      ++revision
      toggle.current = undefined
      observer.disconnect()
      portrait.removeEventListener('change', sync)
      reduced.removeEventListener('change', updatePreference)
      connection?.removeEventListener('change', updatePreference)
      document.removeEventListener('visibilitychange', sync)
      document.removeEventListener('toggle', sync, true)
      player.removeEventListener('error', fallback)
      player.pause()
    }
  }, [])

  return (
    <section className="s-opening" id="hero" aria-label="Featured film">
      <picture>
        <source
          media="(max-width: 760px) and (orientation: portrait)"
          srcSet={directory + 'portrait.webp'}
        />
        <img
          src={directory + 'wide.webp'}
          alt="A frame from Anim-8’s motion portfolio."
          fetchPriority="high"
          width="1600"
          height="900"
        />
      </picture>
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        className={showFrame ? 'is-visible' : undefined}
        onPlaying={() => {
          setPlaying(true)
          setShowFrame(true)
        }}
        onPause={() => setPlaying(false)}
      />
      {ready && (
        <button
          type="button"
          className="s-motion-control"
          onClick={() => toggle.current?.()}
          aria-label={
            playing ? 'Pause background film' : 'Play background film'
          }
          title={playing ? 'Pause motion' : 'Play motion'}
        >
          <span
            aria-hidden="true"
            className={playing ? 's-pause-icon' : 's-play-icon'}
          />
        </button>
      )}
    </section>
  )
}
