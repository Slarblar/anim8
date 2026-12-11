/**
 * Clear paid leave for newcomers still on probation.
 *
 * Usage: npx tsx scripts/mark-probation-crew.ts
 *
 * Matches Frost, Nhan, Huy, and Thuong by a name or email token (accents ignored).
 * A target that matches more than one person is skipped.
 * Requires Redis env vars in .env.local.
 */
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env.local') });

const TARGETS = ['frost', 'nhan', 'huy', 'thuong'] as const;

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function tokens(value: string): string[] {
  return fold(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function matchedTarget(name: string, email: string): (typeof TARGETS)[number] | null {
  const parts = new Set([...tokens(name), ...tokens(email.split('@')[0] ?? '')]);
  for (const target of TARGETS) {
    if (parts.has(target)) return target;
  }
  return null;
}

async function main() {
  const url = process.env.STORAGE_KV_REST_API_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.STORAGE_KV_REST_API_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    console.error('Missing Redis credentials in .env.local. Paid leave was not changed in the live directory.');
    process.exit(1);
  }

  const { listCrewMembers, setCrewMemberOnProbation } = await import('../lib/crew-directory');
  const { recomputePtoBalanceForMember } = await import('../lib/pto-accrual');
  const members = await listCrewMembers();

  const groups = new Map<string, typeof members>();
  for (const target of TARGETS) groups.set(target, []);
  for (const member of members) {
    const target = matchedTarget(member.name, member.email);
    if (!target) continue;
    groups.get(target)?.push(member);
  }

  let updated = 0;
  for (const target of TARGETS) {
    const matches = groups.get(target) ?? [];
    if (matches.length !== 1) {
      console.log(
        matches.length === 0
          ? `No directory match for ${target}.`
          : `Skipped ${target} — ${matches.length} matches: ${matches.map((m) => m.name).join(', ')}.`
      );
      continue;
    }

    const member = matches[0];
    await setCrewMemberOnProbation(member.email, true);
    const result = await recomputePtoBalanceForMember(member.email);
    updated += 1;
    console.log(
      `${member.name} <${member.email}> marked on probation. Paid leave is now ${result.balanceDays} day(s) (was ${member.ptoBalanceDays}).`
    );
  }

  if (updated === 0) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
