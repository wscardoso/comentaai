const base = process.env.CRON_BASE_URL || 'http://app:3000';
const secret = process.env.CRON_SECRET || '';

if (secret.length < 16) {
  console.error('[cron] CRON_SECRET ausente ou inválido');
  process.exit(1);
}

const running = new Set();

async function call(name) {
  if (running.has(name)) return;
  running.add(name);
  try {
    const response = await fetch(`${base}/api/cron/${name}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(15 * 60 * 1000),
    });
    await response.arrayBuffer();
    if (!response.ok) {
      console.error(`[cron] ${name} respondeu HTTP ${response.status}`);
    }
  } catch {
    console.error(`[cron] falha ao executar ${name}`);
  } finally {
    running.delete(name);
  }
}

function tick() {
  void call('publish');
  void call('nurture');
}

tick();
setInterval(tick, 60_000);
process.on('SIGTERM', () => process.exit(0));
