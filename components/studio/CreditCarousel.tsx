'use client';

import { useEffect, useState } from 'react';
import type { CreditLogo } from '@/lib/credit-logos-shared';
import './credit-carousel.css';

const DESKTOP_VISIBLE = 4;
const MOBILE_VISIBLE = 2;

export function CreditCarousel({ logos }: { logos: CreditLogo[] }) {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(3);
  const [reduced, setReduced] = useState(false);
  const [paused, setPaused] = useState(false);
  const maxIndex = Math.max(0, logos.length - visible);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const fit = query.matches ? MOBILE_VISIBLE : DESKTOP_VISIBLE;
      const next = logos.length > fit ? fit : Math.max(1, logos.length > 1 ? logos.length - 1 : 1);
      setVisible(next);
      setReduced(motion.matches);
    };
    sync();
    query.addEventListener('change', sync);
    motion.addEventListener('change', sync);
    return () => {
      query.removeEventListener('change', sync);
      motion.removeEventListener('change', sync);
    };
  }, [logos.length]);

  useEffect(() => {
    setIndex((current) => Math.min(current, maxIndex));
  }, [maxIndex]);

  useEffect(() => {
    if (paused || reduced || maxIndex === 0) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current >= maxIndex ? 0 : current + 1));
    }, 4200);
    return () => window.clearInterval(timer);
  }, [paused, reduced, maxIndex]);

  if (logos.length === 0) return null;

  const step = (direction: -1 | 1) => {
    setIndex((current) => {
      const next = current + direction;
      if (next < 0) return maxIndex;
      if (next > maxIndex) return 0;
      return next;
    });
  };

  return (
    <div
      className={`s-credits-carousel${reduced ? ' is-reduced' : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <button type="button" className="s-credits-nav" aria-label="Previous credits" onClick={() => step(-1)} disabled={maxIndex === 0}>
        ‹
      </button>
      <div className="s-credits-viewport">
        <div
          className="s-credits-track"
          style={{
            transform: `translateX(-${index * (100 / visible)}%)`,
            ['--credits-visible' as string]: visible,
          }}
        >
          {logos.map((logo) => (
            <div className="s-credits-slide" key={logo.id}>
              <a href={logo.href} className={logo.logoUrl ? 's-credits-logo' : undefined}>
                {logo.logoUrl ? (
                  <img src={logo.logoUrl} alt={logo.name} style={{ ['--logo-scale' as string]: `${logo.scale}%` }} />
                ) : (
                  logo.name
                )}
              </a>
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="s-credits-nav" aria-label="Next credits" onClick={() => step(1)} disabled={maxIndex === 0}>
        ›
      </button>
    </div>
  );
}
