export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { assertProductionConfig } = await import('@/lib/ig/production');
  assertProductionConfig();
  const { getStore } = await import('@/lib/ig/store');
  await getStore().ready();
  const { restoreWhatsAppSessions } = await import('@/lib/wa/runtime');
  void restoreWhatsAppSessions();
  if (process.env.CRON_SELF_POLL !== '1') return;
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return;

  const { accessTokenOf, clientFor } = await import('@/app/server');
  const { publishInstallation } = await import('@/lib/ig/schedule');

  const intervalMs = Number(process.env.CRON_POLL_MS || '60000');
  const tick = async () => {
    try {
      const { runExclusiveCron } = await import('@/lib/ig/cron');
      await runExclusiveCron('publish', () =>
        publishInstallation(getStore(), (settings) => {
          const token = accessTokenOf(settings);
          return {
            client: clientFor(settings, token),
            hasCredentials: Boolean(token),
          };
        })
      );
    } catch {
      console.error('[comentaai] cron self-poll failed');
    }
  };

  setInterval(() => {
    void tick();
  }, Number.isFinite(intervalMs) && intervalMs >= 15_000 ? intervalMs : 60_000);
  console.info(
    `[comentaai] cron self-poll every ${intervalMs}ms (CRON_SELF_POLL=1)`
  );
}
