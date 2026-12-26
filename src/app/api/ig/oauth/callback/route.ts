import crypto from 'node:crypto';

import { NextResponse, type NextRequest } from 'next/server';

import { requestOrigin } from '@/app/server';
import { importInstagramAccounts } from '@/lib/ig/accounts';
import { saveFacebookConnection } from '@/lib/ig/facebook-connections';
import {
  authorizeFacebook,
  exchangeCode,
  oauthConfig,
  readOAuthState,
} from '@/lib/ig/oauth';
import { saveOAuthPending } from '@/lib/ig/oauth-pending';
import { allowedReturnOrigin } from '@/lib/ig/oauth-return';
import { getStore } from '@/lib/ig/store';
import { subscribeAccountWebhook } from '@/lib/ig/webhook-subscription';
import { canConnectNumber } from '@/lib/ig/workspace';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const origin = await requestOrigin();
  const code = request.nextUrl.searchParams.get('code');
  const state = readOAuthState(request.nextUrl.searchParams.get('state'));
  const error = request.nextUrl.searchParams.get('error_description');
  const back =
    allowedReturnOrigin(state?.returnOrigin, origin) || origin;
  const go = (key: 'erro' | 'aviso' | 'pick', value: string) => {
    const url = new URL('/conta', back);
    url.searchParams.set(key, value);
    return NextResponse.redirect(url);
  };

  if (!state) return go('erro', 'Estado do login inválido');
  if (!code) return go('erro', error || 'Login cancelado');

  const config = oauthConfig(state.loginHost);
  if (!config) {
    return go('erro', 'Configure as credenciais da Meta no servidor');
  }

  const workspaceId = getStore().read((db) => {
    const account = db.settings.find((item) => item.id === state.accountId);
    const operator = db.operators.find((item) => item.id === state.operatorId);
    if (
      !account ||
      !operator ||
      !canConnectNumber(db, operator, account.workspaceId)
    )
      return null;
    return account.workspaceId;
  });
  if (!workspaceId) return go('erro', 'Seu papel não conecta conta');

  try {
    const redirectUri = `${origin}/api/ig/oauth/callback`;

    if (state.loginHost === 'facebook') {
      const auth = await authorizeFacebook(config, code, redirectUri);
      if (!auth.options.length) {
        throw new Error(
          'Nenhuma Página com conta profissional do Instagram foi encontrada neste login'
        );
      }
      const now = new Date().toISOString();
      await getStore().transaction((db) => {
        saveFacebookConnection(db, {
          operatorId: state.operatorId,
          workspaceIds: [workspaceId],
          userToken: auth.userToken,
          expiresAt: auth.userTokenExpiresAt,
          now,
        });
      });
      const pendingId = crypto.randomUUID();
      saveOAuthPending({
        id: pendingId,
        operatorId: state.operatorId,
        accountId: state.accountId,
        workspaceId,
        appId: config.appId,
        appSecret: config.appSecret,
        loginHost: state.loginHost,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        options: auth.options,
        userToken: auth.userToken,
        userTokenExpiresAt: auth.userTokenExpiresAt,
        grantedScopes: auth.grantedScopes,
      });
      return go('pick', pendingId);
    }

    const connected = await exchangeCode(config, code, redirectUri);
    const accountId = await getStore().transaction((db) => {
      const operator = db.operators.find((item) => item.id === state.operatorId);
      if (!operator) throw new Error('Operador não encontrado');
      const [row] = importInstagramAccounts(db, {
        operator,
        options: [{ connected, workspaceId }],
        loginHost: 'instagram',
        appId: config.appId,
        appSecret: config.appSecret,
        now: new Date().toISOString(),
        preferredAccountId: state.accountId,
      });
      return row!.id;
    });
    await subscribeAccountWebhook(getStore(), accountId);
    return go(
      'aviso',
      `Conectado como @${connected.igUsername || connected.igUserId}`
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha ao conectar a conta';
    return go('erro', message.slice(0, 180));
  }
}
