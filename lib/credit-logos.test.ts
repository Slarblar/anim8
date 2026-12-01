import { describe, expect, it } from 'vitest';
import { clampCreditScale, DEFAULT_CREDIT_SCALE, normalizeCreditLogos } from './credit-logos-shared';

describe('credit logos', () => {
  it('keeps the text wordmark when no logo is uploaded and clamps scale', () => {
    const logos = normalizeCreditLogos([
      { id: 'sao', name: ' Sao House ', href: '/work/sao-house', scale: 400 },
      { name: 'Scoop', href: 'https://example.com/scoop', logoUrl: 'https://blob.example/logo.svg', scale: 10 },
      { name: 'Bad', href: 'javascript:alert(1)' },
    ]);
    expect(logos).toEqual([
      { id: 'sao', name: 'Sao House', href: '/work/sao-house', logoUrl: null, scale: 180 },
      expect.objectContaining({
        name: 'Scoop',
        href: 'https://example.com/scoop',
        logoUrl: 'https://blob.example/logo.svg',
        scale: 40,
      }),
    ]);
  });

  it('uses the default scale when the value is missing', () => {
    expect(clampCreditScale('nope')).toBe(DEFAULT_CREDIT_SCALE);
    expect(normalizeCreditLogos(null)).toBeNull();
    expect(normalizeCreditLogos([])).toEqual([]);
  });
});
