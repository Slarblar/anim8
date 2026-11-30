/** IP builds and full studio retainers live on both Asana pipelines. */
export function usesBothPipelines(engagement?: string | null): boolean {
  return engagement === 'ip' || engagement === 'studio';
}

export function compactClientName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Production Pipeline stores clients on its own "Client" enum
 * (SaoHouse, happi-acres). Creative Pipeline uses "Services Clients"
 * (Sao House, happi-acres). Match those labels, plus the portal name and slug.
 */
export function matchProductionClientOption(
  options: Array<{ gid: string; name: string; enabled: boolean }>,
  names: string[]
): { gid: string; name: string } | null {
  const wanted = new Set<string>();
  for (const name of names) {
    const compact = compactClientName(name);
    if (!compact) continue;
    wanted.add(compact);
    const withoutYear = compact.replace(/(?:19|20)\d{2}$/, '');
    if (withoutYear && withoutYear !== compact) wanted.add(withoutYear);
  }
  const match = options.find((option) => option.enabled && wanted.has(compactClientName(option.name)));
  return match ? { gid: match.gid, name: match.name } : null;
}
