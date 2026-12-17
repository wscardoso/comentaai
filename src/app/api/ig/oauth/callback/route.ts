import crypto from 'node:crypto';

import { NextResponse, type NextRequest } from 'next/server';

import { requestOrigin } from '@/app/server';
import {
  exchangeCode,
  listFacebookAccounts,
  oauthConfig,
  readOAuthState,
} from '@/lib/ig/oauth';
import {
  clearOAuthPending,
  saveOAuthPending,
} from '@/lib/ig/oauth-pending';
import { encryptSecret } from '@/lib/ig/secrets';
import { getStore } from '@/lib/ig/store';

export const dynamic = 'force-dynamic';

async function applyConnected(
  operatorId: string,
  accountId: string,
  loginHost: 'facebook' | 'instagram',
  appId: string,
  appSecret: string,
  connected: {
    accessToken: string;
    igUserId: string;
    igUsername: string;
    accountName: string;
    pageId: string;
  }
) {
  await getStore().transaction((db) => {
    const row = db.settings.find(
      (item) => item.id === accountId && item.operatorId === operatorId
    );
    if (!row) return;
    row.loginHost = loginHost;
    row.igUserId = connected.igUserId;
    row.igUsername = connected.igUsername;
    row.accountName = connected.accountName || row.accountName;
    row.pageId = connected.pageId;
    row.appId = appId;
    row.accessTokenEnc = encryptSecret(connected.accessToken);
    row.appSecretEnc = encryptSecret(appSecret);
    row.sandbox = false;
    row.updatedAt = new Date().toISOString();
  });
}

export async function GET(request: NextRequest) {
  const origin = await requestOrigin();
  const code = request.nextUrl.searchParams.get('code');
  const state = readOAuthState(request.nextUrl.searchParams.get('state'));
  const error = request.nextUrl.searchParams.get('error_description');
  if (!state) {
    return NextResponse.redirect(
      new URL('/conta?erro=Estado+do+login+inválido', origin)
    );
  }
  if (!code) {
    return NextResponse.redirect(
      new URL(
        `/conta?erro=${encodeURIComponent(error || 'Login cancelado')}`,
        origin
      )
    );
  }

  const config = oauthConfig(state.loginHost);
  if (!config) {
    return NextResponse.redirect(
      new URL(
        '/conta?erro=Configure+META_APP_ID+e+META_APP_SECRET+no+servidor',
        origin
      )
    );
  }

  try {
    const redirectUri = `${origin}/api/ig/oauth/callback`;

    if (state.loginHost === 'facebook') {
      const options = await listFacebookAccounts(config, code, redirectUri);
      if (!options.length) {
        throw new Error(
          'Nenhuma Página com conta profissional do Instagram foi encontrada neste login'
        );
      }
      if (options.length === 1) {
        clearOAuthPending();
        await applyConnected(
          state.operatorId,
          state.accountId,
          state.loginHost,
          config.appId,
          config.appSecret,
          options[0]!
        );
        return NextResponse.redirect(
          new URL(
            `/conta?aviso=${encodeURIComponent(`Conectado como @${options[0]!.igUsername || options[0]!.igUserId}`)}`,
            origin
          )
        );
      }
      const pendingId = crypto.randomUUID();
      saveOAuthPending({
        id: pendingId,
        operatorId: state.operatorId,
        accountId: state.accountId,
        appId: config.appId,
        appSecret: config.appSecret,
        loginHost: state.loginHost,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        options,
      });
      return NextResponse.redirect(
        new URL(`/conta?pick=${encodeURIComponent(pendingId)}`, origin)
      );
    }

    const connected = await exchangeCode(config, code, redirectUri);
    clearOAuthPending();
    await applyConnected(
      state.operatorId,
      state.accountId,
      state.loginHost,
      config.appId,
      config.appSecret,
      connected
    );
    return NextResponse.redirect(
      new URL(
        `/conta?aviso=${encodeURIComponent(`Conectado como @${connected.igUsername || connected.igUserId}`)}`,
        origin
      )
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha ao conectar a conta';
    return NextResponse.redirect(
      new URL(
        `/conta?erro=${encodeURIComponent(message.slice(0, 180))}`,
        origin
      )
    );
  }
}
