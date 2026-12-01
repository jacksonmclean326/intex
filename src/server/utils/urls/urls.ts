// fhss-synced-file

/**
 * Ensures that the provided URI is a relative URI.
 *
 * @param uri - The URI string to validate.
 * @returns The original URI if it is relative; otherwise, returns `undefined`.
 */
export function forceRelativeUri(uri: string | undefined): string | undefined {
  uri = uri?.trim();
  if (!uri) return undefined;
  if (uri === '/') return undefined;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(uri)) return undefined;
  if (uri.startsWith('//')) return undefined;
  if (uri.includes('./')) return undefined;

  const firstSeg = uri.split(/[/?#]/, 1).at(0);
  if (firstSeg?.includes(':')) return undefined;

  try {
    const u = new URL(uri, 'http://dummy/');
    if (u.origin !== 'http://dummy') return undefined;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return undefined;
  }
}
