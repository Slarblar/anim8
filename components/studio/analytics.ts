import { getStoredConsent } from '@/lib/cookie-consent'

type AnalyticsWindow = Window & {
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
}
const key = 'anim8.studio.attribution'
const utmKeys = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
]
export function attribution(): Record<string, string> {
  if (getStoredConsent()?.choice !== 'all') return {}
  const params = new URLSearchParams(location.search)
  const incoming = Object.fromEntries(
    utmKeys
      .filter((k) => params.has(k))
      .map((k) => [k, (params.get(k) || '').slice(0, 160)])
  )
  try {
    if (Object.keys(incoming).length || !sessionStorage.getItem(key)) {
      const source = document.referrer
        ? new URL(document.referrer).hostname
        : ''
      const record = {
        ...incoming,
        landing_page: location.pathname,
        ...(source ? { referrer_host: source } : {}),
      }
      sessionStorage.setItem(key, JSON.stringify(record))
    }
    return JSON.parse(sessionStorage.getItem(key) || '{}')
  } catch {
    return incoming
  }
}
export function track(event: string, details: Record<string, string> = {}) {
  if (getStoredConsent()?.choice !== 'all') return
  const host = window as AnalyticsWindow
  const queue = (host.dataLayer ||= [])
  const params = { page_path: location.pathname, ...attribution(), ...details }
  queue.push({ event, ...params })
  if (measurementId && host.gtag) {
    host.gtag('event', event, { ...params, send_to: measurementId })
  }
}
export function clearAttribution() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* Storage can be disabled. */
  }
}

// Supply the studio's measurement ID at build time to deliver events to GA4.
// Without it, an existing tag-manager container can consume the same dataLayer events.
const measurementId = process.env.NEXT_PUBLIC_STUDIO_GA_ID
export function syncMeasurement() {
  if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId)) return
  const enabled = getStoredConsent()?.choice === 'all'
  const host = window as AnalyticsWindow
  Object.assign(host, { ['ga-disable-' + measurementId]: !enabled })
  if (!enabled || document.getElementById('studio-google-tag')) return
  const queue = (host.dataLayer ||= [])
  function gtag(..._args: unknown[]) {
    queue.push(arguments)
  }
  host.gtag = gtag
  gtag('js', new Date())
  gtag('config', measurementId, { send_page_view: false })
  const script = document.createElement('script')
  script.id = 'studio-google-tag'
  script.async = true
  script.src =
    'https://www.googletagmanager.com/gtag/js?id=' +
    encodeURIComponent(measurementId)
  document.head.appendChild(script)
}
