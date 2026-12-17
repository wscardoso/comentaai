export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.CRON_SELF_POLL !== '1') return;
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return;

  const { accessTokenOf, clientFor } = await import('@/app/server');
  const { publishInstallation } = await import('@/lib/ig/schedule');
  const { getStore } = await import('@/lib/ig/store');

  const intervalMs = Number(process.env.CRON_POLL_MS || '60000');
  const tick = async () => {
    try {
      await publishInstallation(getStore(), (settings) => {
        const token = accessTokenOf(settings);
        return {
          client: clientFor(settings, token),
          hasCredentials: Boolean(token),
        };
      });
    } catch (error) {
      console.error('[comentaai] cron self-poll failed:', error);
    }
  };

  setInterval(() => {
    void tick();
  }, Number.isFinite(intervalMs) && intervalMs >= 15_000 ? intervalMs : 60_000);
  console.info(
    `[comentaai] cron self-poll every ${intervalMs}ms (CRON_SELF_POLL=1)`
  );
}
