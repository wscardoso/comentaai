import crypto from 'node:crypto';

import { NextResponse, type NextRequest } from 'next/server';

import { accessTokenOf, appSecretOf, clientFor } from '@/app/server';
import { processComment, processDirectReply } from '@/lib/ig/pipeline';
import { getStore } from '@/lib/ig/store';
import { parseWebhook, verifyHubSignature } from '@/lib/ig/webhook';

function sameToken(expected: string, received: string): boolean {
  const a = crypto.createHash('sha256').update(expected).digest();
  const b = crypto.createHash('sha256').update(received).digest();
  return crypto.timingSafeEqual(a, b);
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('hub.mode');
  const token = request.nextUrl.searchParams.get('hub.verify_token');
  const challenge = request.nextUrl.searchParams.get('hub.challenge');
  if (mode !== 'subscribe' || !token || !challenge) {
    return new Response('forbidden', { status: 403 });
  }
  const globalToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
  const known = globalToken
    ? sameToken(globalToken, token)
    : getStore().read((db) =>
        db.settings.some(
          (item) => !item.archivedAt && sameToken(item.verifyToken, token)
        )
      );
  if (!known) return new Response('forbidden', { status: 403 });
  return new Response(challenge, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const store = getStore();
  const signature = request.headers.get('x-hub-signature-256');
  const envSecret = process.env.META_APP_SECRET || '';
  const items = parseWebhook(body);

  const secretsFor = (igAccountId: string | null) => {
    const settings = store.read((db) =>
      igAccountId
        ? db.settings.filter((item) => !item.archivedAt && item.igUserId === igAccountId)
        : db.settings
    );
    return settings
      .map((item) => appSecretOf(item))
      .filter((secret): secret is string => Boolean(secret));
  };

  const accepted = (igAccountId: string | null) => {
    const secrets = [...secretsFor(igAccountId), envSecret, process.env.INSTAGRAM_APP_SECRET || ''].filter(Boolean);
    return secrets.some((secret) => verifyHubSignature(secret, raw, signature));
  };

  if (items.length === 0) {
    if (!accepted(null)) {
      return NextResponse.json({ error: 'invalid_signature' }, { status: 403 });
    }
    return new Response('ok');
  }

  const origin = (process.env.APP_URL || process.env.PUBLIC_ORIGIN || request.nextUrl.origin).trim().replace(/\/$/, '');
  let retry = false;
  for (const item of items) {
    const settings = store.read(
      (db) =>
        db.settings.find((row) => !row.archivedAt && row.igUserId === item.igAccountId) ?? null
    );
    if (!settings) continue;
    if (!accepted(item.igAccountId)) {
      return NextResponse.json({ error: 'invalid_signature' }, { status: 403 });
    }
    const token = accessTokenOf(settings);
    const client = clientFor(settings, token);
    if (item.type === 'comment') {
      const result = await processComment(store, {
        operatorId: settings.operatorId,
        accountId: settings.id,
        comment: item.comment,
        source: item.source,
        now: new Date(),
        origin,
        client,
        hasCredentials: Boolean(token),
      });
      if (result.retry) retry = true;
    } else {
      await processDirectReply(store, {
        operatorId: settings.operatorId,
        accountId: settings.id,
        senderId: item.senderId,
        text: item.text,
        mid: item.mid,
        now: new Date(),
        origin,
        client,
        sandbox: settings.sandbox,
      });
    }
  }

  if (retry) {
    return NextResponse.json({ error: 'missing_credentials' }, { status: 503 });
  }
  return new Response('ok');
}
