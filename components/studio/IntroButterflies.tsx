'use client'

import { useEffect, useRef, useState } from 'react'

type Point = [number, number]

/** Route as fractions of the intro: in at the bottom right, up through the links, under the heading, out top left. */
const ROUTE: Point[] = [
  [1.02, 1.08],
  [0.89, 0.86],
  [0.78, 0.81],
  [0.66, 0.74],
  [0.55, 0.62],
  [0.44, 0.44],
  [0.34, 0.35],
  [0.24, 0.33],
  [0.15, 0.25],
  [0.06, 0.12],
  [-0.03, -0.15],
]

const FLIGHTS = [
  { size: 30, delay: 0, duration: 3.36, wingbeat: 5, dx: 0, dy: 0 },
  { size: 21, delay: 0.4, duration: 3.68, wingbeat: 5.6, dx: 0.02, dy: -0.06 },
  { size: 16, delay: 0.72, duration: 3.52, wingbeat: 6.2, dx: -0.015, dy: 0.05 },
]

const GRAVITY = 120
const DOWNSTROKE_LIFT = 400
const TETHER = 40
const DRAG = 4
const DOWNSTROKE = 0.4
const BEATS_PER_BURST = 3
const GLIDE_SECONDS = 0.22

/** Wing opening (1 open, ~0.2 folded): a quick downstroke, then a slower recovery. */
function wingOpening(phase: number) {
  const ease = (value: number) => (1 - Math.cos(Math.PI * value)) / 2
  return phase < DOWNSTROKE
    ? 1 - 0.8 * ease(phase / DOWNSTROKE)
    : 0.2 + 0.8 * ease((phase - DOWNSTROKE) / (1 - DOWNSTROKE))
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Smooth curve through the points (Catmull-Rom as cubic Béziers), in pixels. */
function routePath(width: number, height: number, dx: number, dy: number) {
  const points = ROUTE.map(([x, y]): Point => [(x + dx) * width, (y + dy) * height])
  const at = (index: number) => points[Math.max(0, Math.min(points.length - 1, index))]
  const round = (value: number) => Math.round(value * 10) / 10
  let d = `M${round(points[0][0])} ${round(points[0][1])}`
  for (let index = 0; index < points.length - 1; index++) {
    const [p0, p1, p2, p3] = [at(index - 1), at(index), at(index + 1), at(index + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(p2[0])} ${round(p2[1])}`
  }
  return d
}

function Butterfly({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path
        className="s-butterfly-wing s-butterfly-wing--back"
        d="M11.5 20.5C9 18 7.6 14 8.3 11C9.2 8.4 12.4 9.8 13.6 13.6C14.4 16.4 13.4 19.4 11.5 20.5ZM10 13.4a0.9 1.4 0 1 0 1.8 0a0.9 1.4 0 1 0 -1.8 0Z"
      />
      <path
        className="s-butterfly-wing s-butterfly-wing--front"
        d="M13 22.4C12.6 15.5 15 9.6 19.2 8.4C22.8 7.6 24.6 10.8 24 15.2C26.4 16 28.4 17.6 28.7 19.6C29 21.6 27.2 22.6 24.2 22.6C20.4 22.8 16.6 22.7 13 22.4ZM19.3 12.6a1.3 1.8 0 1 0 2.6 0a1.3 1.8 0 1 0 -2.6 0ZM24.3 20.6a1.6 0.7 0 1 0 3.2 0a1.6 0.7 0 1 0 -3.2 0Z"
      />
    </svg>
  )
}

/** A small flight across the intro, once, when its middle reaches the middle of the screen. */
export function IntroButterflies() {
  const ref = useRef<HTMLDivElement>(null)
  const butterflies = useRef<(HTMLSpanElement | null)[]>([])
  const [area, setArea] = useState<{ width: number; height: number } | null>(null)

  useEffect(() => {
    if (!area) return
    const flights = FLIGHTS.map((flight, index) => {
      const route = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      route.setAttribute('d', routePath(area.width, area.height, flight.dx, flight.dy))
      const element = butterflies.current[index]
      return {
        flight,
        element,
        wings: element ? Array.from(element.querySelectorAll<SVGPathElement>('.s-butterfly-wing')) : [],
        route,
        length: route.getTotalLength(),
        scale: flight.size / 30,
        travelled: 0,
        rise: 0,
        riseSpeed: 0,
        phase: 0,
        beatsLeft: BEATS_PER_BURST,
        glide: 0,
        done: false,
      }
    })

    const startedAt = performance.now()
    let previous = startedAt
    let frame = 0

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - previous) / 1000)
      previous = now
      const elapsed = (now - startedAt) / 1000
      let flying = false

      for (const state of flights) {
        if (state.done || !state.element) continue
        flying = true
        const time = elapsed - state.flight.delay
        if (time < 0) continue

        const flapping = state.glide <= 0
        if (flapping) {
          state.phase += dt * state.flight.wingbeat
          if (state.phase >= 1) {
            state.phase -= 1
            state.beatsLeft -= 1
            if (state.beatsLeft <= 0) {
              state.phase = 0
              state.glide = GLIDE_SECONDS
              state.beatsLeft = BEATS_PER_BURST
            }
          }
        } else {
          state.glide -= dt
        }

        const lift = flapping && state.phase < DOWNSTROKE ? DOWNSTROKE_LIFT : 0
        state.riseSpeed += (GRAVITY - lift - state.rise * TETHER) * dt
        state.riseSpeed *= Math.exp(-DRAG * dt)
        state.rise += state.riseSpeed * dt

        const pace = 0.6 + 0.4 * Math.sin((Math.PI / 2) * Math.min(1, time / 0.6))
        state.travelled += pace * (state.length / state.flight.duration) * dt
        if (state.travelled >= state.length) {
          state.done = true
          state.element.style.opacity = '0'
          continue
        }

        const point = state.route.getPointAtLength(state.travelled)
        const half = state.flight.size / 2
        const pitch = clamp(-state.riseSpeed * 0.08, -4, 4)
        const x = point.x - half
        const y = point.y + state.rise * state.scale - half
        state.element.style.opacity = '1'
        state.element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${pitch.toFixed(1)}deg)`

        const front = flapping ? wingOpening(state.phase) : 1
        const back = flapping ? wingOpening((state.phase + 0.93) % 1) : 1
        state.wings.forEach((wing) => {
          const opening = wing.classList.contains('s-butterfly-wing--back') ? back : front
          wing.style.transform = `scaleY(${opening.toFixed(3)})`
        })
      }

      if (flying) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [area])

  useEffect(() => {
    const node = ref.current
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setArea({ width: node.clientWidth, height: node.clientHeight })
        observer.disconnect()
      },
      { rootMargin: '-50% 0px -50% 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className="s-butterflies" aria-hidden>
      {area &&
        FLIGHTS.map((flight, index) => (
          <span
            key={index}
            ref={(element) => {
              butterflies.current[index] = element
            }}
            className="s-butterfly"
          >
            <Butterfly size={flight.size} />
          </span>
        ))}
    </div>
  )
}
