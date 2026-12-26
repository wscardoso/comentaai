import { cronAuthorized, runExclusiveCron } from '@/lib/ig/cron';
import { publishDueGroupPosts } from '@/lib/ig/nurture';
import { getStore } from '@/lib/ig/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    return Response.json({ error: 'cron_off' }, { status: 404 });
  }
  if (!cronAuthorized(request.headers.get('authorization'), secret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  return runExclusiveCron('nurture', async () => {
    const { sendGroupPost } = await import('@/lib/wa/runtime');
    return publishDueGroupPosts(getStore(), new Date(), sendGroupPost);
  })
    .then((run) =>
      Response.json(
        run.skipped
          ? { ok: true, skipped: true }
          : { ok: true, ...run.result }
      )
    )
    .catch(() => {
      console.error('[comentaai] falha ao publicar agendamentos do WhatsApp');
      return Response.json({ error: 'nurture_failed' }, { status: 500 });
    });
}

export function GET(request: Request) {
  return run(request);
}

export function POST(request: Request) {
  return run(request);
}
