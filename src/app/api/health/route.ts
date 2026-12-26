import { getStore } from '@/lib/ig/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (process.env.DATABASE_URL) {
      const { checkDatabaseHealth } = await import('@/lib/ig/prisma-store');
      await checkDatabaseHealth();
    } else {
      getStore().read((db) => db.version);
    }
    return Response.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    console.error('[comentaai] health check failed');
    return Response.json(
      { ok: false },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
