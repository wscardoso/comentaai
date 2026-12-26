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

const CRON_KEY = '__comentaaiCronRunning';

export async function runExclusiveCron<T>(
  name: string,
  task: () => Promise<T>
): Promise<{ skipped: true } | { skipped: false; result: T }> {
  const bag = globalThis as typeof globalThis & {
    [CRON_KEY]?: Set<string>;
  };
  const running = (bag[CRON_KEY] ??= new Set<string>());
  if (running.has(name)) return { skipped: true };
  running.add(name);
  try {
    return { skipped: false, result: await task() };
  } finally {
    running.delete(name);
  }
}
