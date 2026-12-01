'use client';

import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { CreditLogo } from '@/lib/credit-logos-shared';
import './credit-carousel.css';

export function CreditCarousel({ logos }: { logos: CreditLogo[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const loop = logos.length > 1;

  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track || !loop) return;
    const setRate = (rate: number) => {
      for (const animation of track.getAnimations()) animation.playbackRate = rate;
    };
    const slow = () => setRate(0.8);
    const resume = () => setRate(1);
    root.addEventListener('pointerenter', slow);
    root.addEventListener('pointerleave', resume);
    return () => {
      root.removeEventListener('pointerenter', slow);
      root.removeEventListener('pointerleave', resume);
      setRate(1);
    };
  }, [loop, logos]);

  if (logos.length === 0) return null;

  const clip = logos.length > 3;
  const style = {
    '--credits-count': logos.length,
    '--credits-fit': clip ? 3 : Math.min(logos.length, 4),
    '--credits-fit-mobile': Math.min(logos.length, 2),
    '--credits-duration': `${Math.max(56, logos.length * 14) / 1.1 / 1.05}s`,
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
    <div
      ref={rootRef}
      className={`s-credits-carousel${loop ? '' : ' is-static'}${clip ? ' is-clipped' : ''}`}
      style={style}
    >
      <div className="s-credits-viewport">
        <div className="s-credits-track" ref={trackRef}>
          <div className="s-credits-set">{slides('live')}</div>
          {loop ? (
            <div className="s-credits-set" aria-hidden="true">
              {slides('repeat')}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
