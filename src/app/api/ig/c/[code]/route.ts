import { NextResponse } from 'next/server';

import { recordClick } from '@/lib/ig/pipeline';
import { getStore } from '@/lib/ig/store';
import { isHttpUrl } from '@/lib/ig/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!code || code.length > 80) {
    return NextResponse.json({ error: 'invalid_code' }, { status: 400 });
  }
  const found = await recordClick(getStore(), code);
  if (!found || !isHttpUrl(found.destination)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.redirect(found.destination, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
}
