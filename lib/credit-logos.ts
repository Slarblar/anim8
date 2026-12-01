import 'server-only';
import { getKv } from './kv';
import {
  DEFAULT_CREDIT_LOGOS,
  normalizeCreditLogos,
  type CreditLogo,
} from './credit-logos-shared';

export type { CreditLogo } from './credit-logos-shared';
export {
  CREDIT_SCALE_MAX,
  CREDIT_SCALE_MIN,
  DEFAULT_CREDIT_LOGOS,
  DEFAULT_CREDIT_SCALE,
  clampCreditScale,
  normalizeCreditLogos,
} from './credit-logos-shared';

const KEY = 'studio-credit-logos';

export async function getCreditLogos(): Promise<CreditLogo[]> {
  try {
    const stored = await getKv().get<unknown>(KEY);
    if (stored == null) return DEFAULT_CREDIT_LOGOS;
    return normalizeCreditLogos(stored) ?? DEFAULT_CREDIT_LOGOS;
  } catch (error) {
    console.error('Credit logos unavailable', error);
    return DEFAULT_CREDIT_LOGOS;
  }
}

export async function saveCreditLogos(raw: unknown): Promise<CreditLogo[]> {
  const logos = normalizeCreditLogos(raw);
  if (!logos) throw new Error('The credit list was not valid.');
  await getKv().set(KEY, logos);
  return logos;
}
