import crypto from 'node:crypto';

/** True when the scheduler presented the configured bearer secret. */
export function cronAuthorized(
  header: string | null,
  secret: string | undefined
): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const expected = `Bearer ${secret}`;
  const received = Buffer.from(header);
  const wanted = Buffer.from(expected);
  if (received.length !== wanted.length) return false;
  return crypto.timingSafeEqual(received, wanted);
}
