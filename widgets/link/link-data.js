/*
 * Link widget logic without the DOM (unit-tested in tests/link.test.js).
 */

/**
 * A safe http(s) URL from what someone typed, or null.
 * "example.com/x" → "https://example.com/x". Anything that isn't http or
 * https (javascript:, data:, file:, mailto:…) is refused.
 * @param {string} input
 */
export function normalizeUrl(input) {
  let s = String(input ?? '').trim();
  if (!s || /\s/.test(s)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, '')}`;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname || !(u.hostname.includes('.') || u.hostname === 'localhost')) return null;
  if (u.username || u.password) return null;   // user:pass@host is a phishing trick
  return u.href;
}

/** "github.com" (without "www."). */
export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** The badge letter: first letter or digit of the title or host. */
export function initial(text) {
  const m = String(text || '').match(/[\p{L}\p{N}]/u);
  return m ? m[0].toUpperCase() : '?';
}

/** A stable colour slot (0–7) for a host, so a site always gets the same tint. */
export function colorSlot(host) {
  let hsh = 0;
  for (const ch of String(host)) hsh = (hsh * 31 + ch.codePointAt(0)) >>> 0;
  return hsh % 8;
}
