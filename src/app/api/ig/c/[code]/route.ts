import { NextResponse } from 'next/server';

import { recordClick } from '@/lib/ig/pipeline';
import { getStore } from '@/lib/ig/store';
import { isHttpUrl } from '@/lib/ig/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isLaunchPath(value: string): boolean {
  return /^\/g\/[a-z0-9-]+(?:\?c=[^&]+)?$/.test(value);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!code || code.length > 80) {
    return NextResponse.json({ error: 'invalid_code' }, { status: 400 });
  }
  const found = await recordClick(getStore(), code);
  if (!found) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const destination = isLaunchPath(found.destination)
    ? new URL(found.destination, request.url).toString()
    : found.destination;
  if (!isHttpUrl(destination)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.redirect(destination, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
}
