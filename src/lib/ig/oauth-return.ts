/** Only allow returning to the configured site or a local development panel. */
export function allowedReturnOrigin(
  candidate: string | null | undefined,
  configured: string
): string | null {
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.origin !== candidate.replace(/\/$/, '')) return null;
    if (url.origin === new URL(configured).origin) return url.origin;
    if (
      process.env.NODE_ENV !== 'production' &&
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ) {
      return url.origin;
    }
  } catch {
    return null;
  }
  return null;
}
