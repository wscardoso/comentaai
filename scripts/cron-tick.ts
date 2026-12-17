/**
 * Calls the local publish cron once.
 * Usage: set CRON_SECRET=... && npx tsx scripts/cron-tick.ts
 * Optional: CRON_URL=http://localhost:3000/api/cron/publish
 */

async function main() {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('CRON_SECRET must have at least 16 characters');
  }
  const url =
    process.env.CRON_URL || 'http://localhost:3000/api/cron/publish';
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${body}`);
  }
  console.log(body);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
