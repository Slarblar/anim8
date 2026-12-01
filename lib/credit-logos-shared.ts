export const CREDIT_SCALE_MIN = 40;
export const CREDIT_SCALE_MAX = 180;
export const DEFAULT_CREDIT_SCALE = 100;

export type CreditLogo = {
  id: string;
  name: string;
  href: string;
  /** Public logo image. Missing means the site's text wordmark. */
  logoUrl: string | null;
  /** Percent of the carousel slot height. 100 fills the row. */
  scale: number;
};

export const DEFAULT_CREDIT_LOGOS: CreditLogo[] = [
  { id: 'veefriends', name: 'VeeFriends', href: '/work/veefriends', logoUrl: null, scale: DEFAULT_CREDIT_SCALE },
  { id: 'insomniac-rnbw', name: 'Insomniac × RNBW', href: '/work/insomniac-rnbw', logoUrl: null, scale: DEFAULT_CREDIT_SCALE },
  { id: 'sao-house', name: 'Sao House', href: '/work/sao-house', logoUrl: null, scale: DEFAULT_CREDIT_SCALE },
  { id: 'slcscoop', name: 'SLCSCOOP', href: '/work/slcscoop', logoUrl: null, scale: DEFAULT_CREDIT_SCALE },
];

export function clampCreditScale(value: unknown): number {
  const scale = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(scale)) return DEFAULT_CREDIT_SCALE;
  return Math.min(CREDIT_SCALE_MAX, Math.max(CREDIT_SCALE_MIN, Math.round(scale)));
}

function safeHref(value: string): string | null {
  if (value.startsWith('/') && !value.startsWith('//')) return value.slice(0, 300);
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** null when the stored value is not a logo list. An empty list is intentional. */
export function normalizeCreditLogos(raw: unknown): CreditLogo[] | null {
  if (!Array.isArray(raw)) return null;
  const logos: CreditLogo[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === 'string' ? row.name.trim().slice(0, 80) : '';
    const href = typeof row.href === 'string' ? safeHref(row.href.trim()) : null;
    if (!name || !href) continue;
    const id = typeof row.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(row.id)
      ? row.id
      : crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const logoUrl = typeof row.logoUrl === 'string' && safeHref(row.logoUrl) ? row.logoUrl : null;
    logos.push({ id, name, href, logoUrl, scale: clampCreditScale(row.scale) });
  }
  return logos.slice(0, 24);
}
