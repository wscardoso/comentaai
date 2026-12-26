import { accessTokenOf, clientFor } from '@/app/server';
import { cronAuthorized, runExclusiveCron } from '@/lib/ig/cron';
import { publishInstallation } from '@/lib/ig/schedule';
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
  return runExclusiveCron('publish', () =>
    publishInstallation(getStore(), (settings) => {
      const token = accessTokenOf(settings);
      return {
        client: clientFor(settings, token),
        hasCredentials: Boolean(token),
      };
    })
  )
    .then((run) =>
      Response.json(
        run.skipped
          ? { ok: true, skipped: true }
          : { ok: true, published: run.result }
      )
    )
    .catch(() => {
      console.error('[comentaai] falha ao publicar agendamentos do Instagram');
      return Response.json({ error: 'publish_failed' }, { status: 500 });
    });
}

export function GET(request: Request) {
  return run(request);
}

export function POST(request: Request) {
  return run(request);
}
