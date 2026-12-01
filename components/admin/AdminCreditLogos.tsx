'use client';

import { useState } from 'react';
import { CreditCarousel } from '@/components/studio/CreditCarousel';
import {
  adminAlertError,
  adminAlertSuccess,
  adminBody,
  adminBtnDanger,
  adminBtnGhost,
  adminBtnPrimary,
  adminBtnSecondary,
  adminCard,
  adminInput,
  adminLabel,
  adminSectionTitle,
} from '@/components/admin/admin-ui';
import {
  CREDIT_SCALE_MAX,
  CREDIT_SCALE_MIN,
  DEFAULT_CREDIT_LOGOS,
  DEFAULT_CREDIT_SCALE,
  type CreditLogo,
} from '@/lib/credit-logos-shared';

function newLogo(): CreditLogo {
  return {
    id: crypto.randomUUID().replace(/-/g, '').slice(0, 12),
    name: '',
    href: '/work/',
    logoUrl: null,
    scale: DEFAULT_CREDIT_SCALE,
  };
}

export function AdminCreditLogos({ initialLogos }: { initialLogos: CreditLogo[] }) {
  const [logos, setLogos] = useState(initialLogos);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const update = (id: string, patch: Partial<CreditLogo>) => {
    setLogos((current) => current.map((logo) => (logo.id === id ? { ...logo, ...patch } : logo)));
  };

  const move = (index: number, direction: -1 | 1) => {
    setLogos((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const upload = async (id: string, file: File) => {
    setBusy(id);
    setError(null);
    try {
      const body = new FormData();
      body.set('file', file);
      const res = await fetch('/api/admin/credits/upload', { method: 'POST', body });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not upload that logo.');
      update(id, { logoUrl: data.url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload that logo.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/credits', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ logos }),
      });
      const data = (await res.json()) as { logos?: CreditLogo[]; error?: string };
      if (!res.ok || !data.logos) throw new Error(data.error || 'Could not save credits.');
      setLogos(data.logos);
      setNotice('Credits saved. The homepage carousel uses this list.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save credits.');
    } finally {
      setBusy(null);
    }
  };

  const preview = logos.filter((logo) => logo.name.trim() && logo.href.trim());

  return (
    <div className="space-y-6">
      <div>
        <h1 className={adminSectionTitle}>Credit carousel</h1>
        <p className={`${adminBody} mt-2 max-w-2xl`}>
          Manage the looping homepage credit strip here. Each entry can use the original text wordmark or an uploaded logo (SVG recommended).
          Set the link, adjust the logo scale, and save to publish.
        </p>
      </div>

      {error ? <p className={adminAlertError}>{error}</p> : null}
      {notice ? <p className={adminAlertSuccess}>{notice}</p> : null}

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#14141a] px-4 py-3 text-[#f6f6ee]">
        {preview.length ? <CreditCarousel logos={preview} /> : <p className={adminBody}>Add a name and link to preview the carousel.</p>}
      </div>

      <div className="space-y-4">
        {logos.map((logo, index) => (
          <article key={logo.id} className={adminCard}>
            <div className="grid gap-4 min-[720px]:grid-cols-[160px_1fr]">
              <div className="flex h-16 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#14141a] px-3">
                {logo.logoUrl ? (
                  <img
                    src={logo.logoUrl}
                    alt=""
                    className="w-auto max-w-full object-contain"
                    style={{ height: `${logo.scale}%`, maxHeight: '100%' }}
                  />
                ) : (
                  <span className="text-lg font-semibold tracking-tight text-[#f6f6ee]">{logo.name || 'Text style'}</span>
                )}
              </div>
              <div className="grid gap-3 min-[640px]:grid-cols-2">
                <label>
                  <span className={adminLabel}>Name / plain text</span>
                  <input className={adminInput} value={logo.name} onChange={(event) => update(logo.id, { name: event.target.value })} />
                </label>
                <label>
                  <span className={adminLabel}>Link</span>
                  <input className={adminInput} value={logo.href} onChange={(event) => update(logo.id, { href: event.target.value })} />
                </label>
                <div className="min-[640px]:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className={adminLabel}>Logo scale</span>
                    <span className="font-mono text-xs text-brand-cyan">{logo.scale}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" className={adminBtnGhost} onClick={() => update(logo.id, { scale: Math.max(CREDIT_SCALE_MIN, logo.scale - 5) })} aria-label={`Decrease ${logo.name || 'logo'} scale`}>
                      Decrease
                    </button>
                    <input
                      type="range"
                      min={CREDIT_SCALE_MIN}
                      max={CREDIT_SCALE_MAX}
                      step={5}
                      value={logo.scale}
                      aria-label={`${logo.name || 'Logo'} scale`}
                      className="w-full accent-[#38c2d6]"
                      onChange={(event) => update(logo.id, { scale: Number(event.target.value) })}
                    />
                    <button type="button" className={adminBtnGhost} onClick={() => update(logo.id, { scale: Math.min(CREDIT_SCALE_MAX, logo.scale + 5) })} aria-label={`Increase ${logo.name || 'logo'} scale`}>
                      Increase
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <label className={adminBtnSecondary}>
                {busy === logo.id ? 'Uploading…' : logo.logoUrl ? 'Replace logo' : 'Upload logo (SVG)'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  disabled={busy !== null}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void upload(logo.id, file);
                  }}
                />
              </label>
              {logo.logoUrl ? (
                <button type="button" className={adminBtnGhost} onClick={() => update(logo.id, { logoUrl: null })}>
                  Use plain text
                </button>
              ) : null}
              <button type="button" className={adminBtnGhost} onClick={() => move(index, -1)} disabled={index === 0}>
                Move up
              </button>
              <button type="button" className={adminBtnGhost} onClick={() => move(index, 1)} disabled={index === logos.length - 1}>
                Move down
              </button>
              <button type="button" className={adminBtnDanger} onClick={() => setLogos((current) => current.filter((item) => item.id !== logo.id))}>
                Remove
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={adminBtnSecondary} onClick={() => setLogos((current) => [...current, newLogo()])}>
          Add credit
        </button>
        <button type="button" className={adminBtnGhost} onClick={() => setLogos(DEFAULT_CREDIT_LOGOS)}>
          Restore defaults
        </button>
        <button type="button" className={adminBtnPrimary} disabled={busy !== null} onClick={() => void save()}>
          {busy === 'save' ? 'Saving…' : 'Save carousel'}
        </button>
      </div>
    </div>
  );
}
