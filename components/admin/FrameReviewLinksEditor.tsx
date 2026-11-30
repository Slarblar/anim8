'use client';

import { useId, useRef, useState } from 'react';
import type { FrameReviewLink } from '@/lib/frame-review-links';
import { adminInput, adminBtnSecondary, adminLabel } from './admin-ui';

type Props = { links: FrameReviewLink[]; onChange: (links: FrameReviewLink[]) => void; disabled?: boolean };

export function FrameReviewLinksEditor({ links, onChange, disabled }: Props) {
  const prefix = useId();
  const serial = useRef(links.length);
  const [keys, setKeys] = useState(() => links.map((_, i) => i));
  function change(index: number, field: keyof FrameReviewLink, value: string) {
    onChange(links.map((link, i) => i === index ? { ...link, [field]: value } : link));
  }
  return <fieldset disabled={disabled} className="min-w-0 space-y-3">
    <legend className={adminLabel}>Frame.io review links</legend>
    <p className="text-sm text-text-muted">Each title appears as a review button in this client’s portal.</p>
    {links.map((link, i) => <div key={keys[i]} className="grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-[1fr_1.7fr_auto] sm:items-end">
      <label className="min-w-0 text-sm" htmlFor={prefix + keys[i] + 'title'}>Review title
        <input id={prefix + keys[i] + 'title'} className={adminInput} value={link.label} maxLength={100} required placeholder="Launch film · Round 2" onChange={e => change(i, 'label', e.target.value)} />
      </label>
      <label className="min-w-0 text-sm" htmlFor={prefix + keys[i] + 'url'}>Share link
        <input id={prefix + keys[i] + 'url'} className={adminInput} type="url" value={link.url} required placeholder="https://f.io/…" onChange={e => change(i, 'url', e.target.value)} />
      </label>
      <button type="button" className={adminBtnSecondary} aria-label={`Remove ${link.label || 'review link ' + (i + 1)}`} onClick={() => { setKeys(keys.filter((_, j) => j !== i)); onChange(links.filter((_, j) => j !== i)); }}>Remove</button>
    </div>)}
    <button type="button" className={adminBtnSecondary} onClick={() => { setKeys([...keys, serial.current++]); onChange([...links, { label: '', url: '' }]); }}>Add review link</button>
  </fieldset>;
}
