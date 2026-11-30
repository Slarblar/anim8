'use client'
import { FormEvent, useEffect, useRef, useState } from 'react'
import {
  engagementTypes,
  serviceOrigin,
  studioEmail,
} from '@/lib/studio-content'
import { attribution, track } from './analytics'
export function Inquiry() {
  const [state, setState] = useState<'ready' | 'sending' | 'sent' | 'error'>(
    'ready'
  )
  const [interest, setInterest] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const busy = useRef(false)
  const confirm = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const params = new URLSearchParams(location.search),
      choice = params.get('engagement')
    const field = form.current?.elements.namedItem('engagement')
    if (
      field instanceof HTMLSelectElement &&
      engagementTypes.some((t) => t === choice)
    )
      field.value = choice!
    setInterest((params.get('interest') || '').slice(0, 140))
  }, [])
  useEffect(() => {
    if (state === 'sent') confirm.current?.focus()
  }, [state])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy.current) return
    const el = e.currentTarget,
      data = new FormData(el)
    const val = (key: string) => String(data.get(key) || '').trim()
    for (const key of ['name', 'email', 'company', 'message']) {
      const field = el.elements.namedItem(key) as
        HTMLInputElement | HTMLTextAreaElement
      if (!val(key)) {
        field.setCustomValidity('Please complete this field.')
        field.reportValidity()
        return
      }
    }
    busy.current = true
    setState('sending')
    const extras = [
      interest && 'Interest: ' + interest,
      val('discipline') && 'Discipline: ' + val('discipline'),
      val('timeline') && 'Timeline: ' + val('timeline'),
      val('budget') && 'Approximate budget: ' + val('budget'),
      ...Object.entries(attribution()).map(([k, v]) => k + ': ' + v),
    ].filter(Boolean)
    const payload = {
      name: val('name'),
      email: val('email'),
      company: val('company'),
      phone: val('phone'),
      projectType: val('engagement'),
      message: [val('message'), ...extras].join('\n\n'),
    }
    try {
      const res = await fetch(serviceOrigin + '/api/submit-contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json()
      if (!res.ok || body?.success !== true)
        throw new Error('Delivery unconfirmed')
      track('inquiry_submitted', { engagement: val('engagement') })
      setState('sent')
    } catch {
      setState('error')
    } finally {
      busy.current = false
    }
  }
  if (state === 'sent')
    return (
      <div className="s-confirm">
        <h2 ref={confirm} tabIndex={-1}>
          Brief received.
        </h2>
        <p>
          Your inquiry reached the studio. We’ll follow up at the work email you
          supplied.
        </p>
        <a href="/work" className="s-btn">
          Explore the work
        </a>
      </div>
    )
  return (
    <form
      ref={form}
      className="s-form"
      onSubmit={submit}
      onInput={(e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        )
          e.target.setCustomValidity('')
      }}
    >
      <div className="s-field-pair">
        <label>
          Name
          <input name="name" autoComplete="name" required maxLength={150} />
        </label>
        <label>
          Work email
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
          />
        </label>
      </div>
      <label>
        Company or agency
        <input
          name="company"
          autoComplete="organization"
          required
          maxLength={200}
        />
      </label>
      <label>
        Type of engagement
        <select name="engagement" required defaultValue="">
          <option value="" disabled>
            Choose an engagement
          </option>
          {engagementTypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Project brief
        <textarea
          name="message"
          rows={4}
          required
          maxLength={6000}
          placeholder="What are you making, and where will it live?"
        />
      </label>
      {interest && <p className="s-interest">Regarding {interest}</p>}
      <details className="s-details">
        <summary>
          Add production details <small>optional</small>
        </summary>
        <div>
          <label>
            Discipline
            <select name="discipline" defaultValue="">
              <option value="">Choose a discipline</option>
              {[
                'Creative direction',
                '3D animation',
                'Character design',
                'Brand identity',
                'IP and world-building',
                'Motion graphics',
                'Video production and editing',
                'Visual effects',
                'Design retainer',
                'Animation retainer',
                'Other',
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="s-field-pair">
            <label>
              Budget range
              <input
                name="budget"
                maxLength={120}
                placeholder="Range and currency"
              />
            </label>
            <label>
              Desired timeline
              <input
                name="timeline"
                maxLength={160}
                placeholder="Target delivery date"
              />
            </label>
          </div>
          <label>
            Phone
            <input name="phone" type="tel" autoComplete="tel" maxLength={60} />
          </label>
        </div>
      </details>
      <button className="s-btn" disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Send inquiry'}
      </button>
      <p aria-live="polite" className="s-form-feedback">
        {state === 'sending' ? 'Sending your inquiry to the studio.' : ''}
      </p>
      {state === 'error' && (
        <p role="alert">
          We couldn’t confirm delivery. Your brief is still here. Try again or{' '}
          <a className="s-link" href={'mailto:' + studioEmail}>
            email the studio
          </a>
          .
        </p>
      )}
    </form>
  )
}
