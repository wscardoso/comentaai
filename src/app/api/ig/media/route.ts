import { NextResponse } from 'next/server';

import { accessTokenOf, requirePanel } from '@/app/server';
import { listRecentMedia, oauthConfigured } from '@/lib/ig/oauth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { settings } = await requirePanel();
  const token = accessTokenOf(settings);
  if (settings.sandbox || !token || !settings.igUserId) {
    return NextResponse.json({
      media: [],
      reason: settings.sandbox
        ? 'sandbox'
        : !oauthConfigured() && !token
          ? 'missing_oauth'
          : 'missing_credentials',
    });
  }
  try {
    const media = await listRecentMedia(
      settings.loginHost,
      settings.graphVersion,
      settings.igUserId,
      token
    );
    return NextResponse.json({ media });
  } catch (error) {
    return NextResponse.json(
      {
        media: [],
        error: error instanceof Error ? error.message : 'falha_media',
      },
      { status: 502 }
    );
  }
}
