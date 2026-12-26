import { NextResponse, type NextRequest } from 'next/server';

import { requestOrigin, requirePanel } from '@/app/server';
import {
  authorizationUrl,
  createOAuthState,
  oauthConfig,
} from '@/lib/ig/oauth';
import { allowedReturnOrigin } from '@/lib/ig/oauth-return';
import { getStore } from '@/lib/ig/store';
import type { LoginHost } from '@/lib/ig/types';
import { canConnectNumber } from '@/lib/ig/workspace';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const origin = await requestOrigin();
  const { operator, settings, workspace } = await requirePanel();
  const allowed = getStore().read((db) =>
    canConnectNumber(db, operator, workspace.id)
  );
  if (!allowed) {
    return NextResponse.redirect(
      new URL('/conta?erro=Seu+papel+não+conecta+conta', origin)
    );
  }
  const hostParam = request.nextUrl.searchParams.get('host');
  const loginHost: LoginHost =
    hostParam === 'instagram' || hostParam === 'facebook'
      ? hostParam
      : settings.loginHost;
  const config = oauthConfig(loginHost, settings.graphVersion);
  if (!config) {
    return NextResponse.redirect(
      new URL(
        `/conta?erro=${encodeURIComponent(
          loginHost === 'instagram'
            ? 'O login direto pelo Instagram ainda não está configurado. Use o Facebook.'
            : 'Configure META_APP_ID e META_APP_SECRET no servidor'
        )}`,
        request.url
      )
    );
  }
  const redirectUri = `${origin}/api/ig/oauth/callback`;
  const incomingHost =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host');
  const incomingProto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    request.nextUrl.protocol.replace(':', '');
  const returnOrigin = incomingHost
    ? allowedReturnOrigin(`${incomingProto}://${incomingHost}`, origin)
    : null;
  const state = createOAuthState({
    operatorId: operator.id,
    accountId: settings.id,
    loginHost,
    ...(returnOrigin ? { returnOrigin } : {}),
  });
  return NextResponse.redirect(authorizationUrl(config, redirectUri, state));
}
