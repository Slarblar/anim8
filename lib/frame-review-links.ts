export type FrameReviewLink = { label: string; url: string };

export function normalizeFrameReviewLinks(value: unknown): FrameReviewLink[] {
  if (!Array.isArray(value)) throw new Error('Provide a list of Frame.io review links.');
  const urls = new Set<string>();
  return value.map((entry, index) => {
    const label = typeof entry?.label === 'string' ? entry.label.trim() : '';
    const raw = typeof entry?.url === 'string' ? entry.url.trim() : '';
    if (!label || label.length > 100) throw new Error(`Give link ${index + 1} a title of 1–100 characters.`);
    let parsed: URL;
    try { parsed = new URL(raw); } catch { throw new Error(`Paste the full share URL for “${label}”.`); }
    const host = parsed.hostname;
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port ||
        !(host === 'f.io' || host === 'frame.io' || host.endsWith('.frame.io')) ||
        parsed.pathname === '/') throw new Error(`Use a Frame.io HTTPS share link for “${label}”.`);
    if (urls.has(parsed.href)) throw new Error(`“${label}” uses a link already in this list.`);
    urls.add(parsed.href);
    return { label, url: parsed.href };
  });
}
