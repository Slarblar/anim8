'use client';

import type { CSSProperties } from 'react';
import type { CreditLogo } from '@/lib/credit-logos-shared';
import './credit-carousel.css';

export function CreditCarousel({ logos }: { logos: CreditLogo[] }) {
  if (logos.length === 0) return null;

  const loop = logos.length > 1;
  const style = {
    '--credits-count': logos.length,
    '--credits-fit': Math.min(logos.length, 4),
    '--credits-fit-mobile': Math.min(logos.length, 2),
    '--credits-duration': `${Math.max(22, logos.length * 6)}s`,
  } as CSSProperties;

  const slides = (copy: 'live' | 'repeat') =>
    logos.map((logo) => (
      <div className="s-credits-slide" key={`${copy}-${logo.id}`}>
        <a href={logo.href} tabIndex={copy === 'repeat' ? -1 : undefined}>
          {logo.logoUrl ? (
            <img src={logo.logoUrl} alt={logo.name} style={{ '--logo-scale': `${logo.scale / 100}` } as CSSProperties} />
          ) : (
            <span>{logo.name}</span>
          )}
        </a>
      </div>
    ));

  return (
    <div className={`s-credits-carousel${loop ? '' : ' is-static'}`} style={style}>
      <div className="s-credits-track">
        <div className="s-credits-set">{slides('live')}</div>
        {loop ? (
          <div className="s-credits-set" aria-hidden="true">
            {slides('repeat')}
          </div>
        ) : null}
      </div>
    </div>
  );
}
