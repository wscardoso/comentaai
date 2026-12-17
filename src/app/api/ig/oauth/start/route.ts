import { NextResponse, type NextRequest } from 'next/server';

import { requestOrigin, requirePanel } from '@/app/server';
import {
  authorizationUrl,
  createOAuthState,
  oauthConfig,
} from '@/lib/ig/oauth';
import type { LoginHost } from '@/lib/ig/types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const origin = await requestOrigin();
  const { operator, settings } = await requirePanel();
  const hostParam = request.nextUrl.searchParams.get('host');
  const loginHost: LoginHost =
    hostParam === 'instagram' || hostParam === 'facebook'
      ? hostParam
      : settings.loginHost;
  const config = oauthConfig(loginHost, settings.graphVersion);
  if (!config) {
    return NextResponse.redirect(
      new URL(
        '/conta?erro=Configure+META_APP_ID+e+META_APP_SECRET+no+servidor',
        origin
      )
    );
  }
  const redirectUri = `${origin}/api/ig/oauth/callback`;
  const state = createOAuthState({
    operatorId: operator.id,
    accountId: settings.id,
    loginHost,
  });
  return NextResponse.redirect(authorizationUrl(config, redirectUri, state));
}
