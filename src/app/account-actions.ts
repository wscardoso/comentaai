'use server';

import crypto from 'node:crypto';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  findInstagramAccount,
  importInstagramAccounts,
  moveInstagramAccount,
  removeInstagramAccount,
} from '@/lib/ig/accounts';
import { saveFacebookConnection } from '@/lib/ig/facebook-connections';
import {
  facebookAccountsFromToken,
  facebookGrantedScopes,
  oauthConfig,
} from '@/lib/ig/oauth';
import {
  clearOAuthPending,
  readOAuthPending,
  saveOAuthPending,
} from '@/lib/ig/oauth-pending';
import { decryptSecret, signSession } from '@/lib/ig/secrets';
import { getStore } from '@/lib/ig/store';
import { subscribeAccountWebhook } from '@/lib/ig/webhook-subscription';
import { canConnectNumber } from '@/lib/ig/workspace';
import { disconnectNumber } from '@/lib/wa/runtime';

import {
  SESSION_COOKIE,
  requirePanel,
  sessionCookieOptions,
} from './server';

function finish(key: 'erro' | 'aviso' | 'pick', value: string): never {
  redirect(`/conta?${new URLSearchParams({ [key]: value }).toString()}`);
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message.slice(0, 220)
    : 'Não foi possível concluir a operação';
}

async function syncSession(operatorId: string, workspaceId: string, preferred?: string | null) {
  const accountId = getStore().read((db) => {
    const rows = db.settings.filter(
      (item) => item.workspaceId === workspaceId && !item.archivedAt
    );
    return (
      rows.find((item) => item.id === preferred)?.id ??
      rows.find((item) => !item.sandbox)?.id ??
      rows[0]?.id ??
      null
    );
  });
  const jar = await cookies();
  jar.set(
    SESSION_COOKIE,
    signSession(operatorId, accountId, workspaceId),
    sessionCookieOptions()
  );
}

export async function importOAuthAccounts(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  const pendingId = String(formData.get('pendingId') ?? '');
  const pending = readOAuthPending(pendingId);
  if (
    !pending ||
    pending.operatorId !== operator.id ||
    (pending.workspaceId
      ? pending.workspaceId !== workspace.id
      : pending.accountId !== settings.id)
  ) {
    return finish('erro', 'Escolha expirada. Conecte de novo');
  }

  const selected = [...new Set(formData.getAll('selected').map(String))];
  let error = '';
  let imported: string[] = [];
  try {
    imported = await getStore().transaction((db) => {
      const options = selected.map((pageId) => {
        const connected = pending.options.find((item) => item.pageId === pageId);
        if (!connected) throw new Error('Conta selecionada não encontrada');
        const existing = findInstagramAccount(db, connected.igUserId);
        const workspaceId =
          existing && !existing.archivedAt
            ? existing.workspaceId
            : String(formData.get(`workspace:${pageId}`) || workspace.id);
        return { connected, workspaceId };
      });
      const now = new Date().toISOString();
      const rows = importInstagramAccounts(db, {
        operator,
        options,
        loginHost: pending.loginHost,
        appId: pending.appId,
        appSecret: pending.appSecret,
        now,
        grantedScopes: pending.grantedScopes,
        preferredAccountId: pending.accountId,
      });
      saveFacebookConnection(db, {
        operatorId: operator.id,
        workspaceIds: [
          ...rows.map((row) => row.workspaceId),
          ...(canConnectNumber(db, operator, workspace.id) ? [workspace.id] : []),
        ],
        userToken: pending.userToken,
        expiresAt: pending.userTokenExpiresAt,
        now,
      });
      return rows.map((row) => row.id);
    });
  } catch (err) {
    error = messageOf(err);
  }
  if (error) {
    redirect(
      `/conta?${new URLSearchParams({ pick: pendingId, erro: error }).toString()}`
    );
  }
  clearOAuthPending(pendingId);

  // Subscribe in small batches to avoid overwhelming the Meta API.
  for (let i = 0; i < imported.length; i += 4) {
    await Promise.all(
      imported
        .slice(i, i + 4)
        .map((id) => subscribeAccountWebhook(getStore(), id))
    );
  }

  const preferred = getStore().read((db) => {
    const current = db.settings.find(
      (item) =>
        item.id === settings.id &&
        item.workspaceId === workspace.id &&
        !item.archivedAt
    );
    if (current && !current.sandbox) return current.id;
    return (
      db.settings.find(
        (item) => imported.includes(item.id) && item.workspaceId === workspace.id
      )?.id ?? current?.id
    );
  });
  await syncSession(operator.id, workspace.id, preferred);
  revalidatePath('/', 'layout');
  finish(
    'aviso',
    imported.length === 1
      ? '1 conta do Instagram conectada.'
      : `${imported.length} contas do Instagram conectadas.`
  );
}

export async function cancelOAuthImport(formData: FormData) {
  const { operator } = await requirePanel();
  const id = String(formData.get('pendingId') ?? '');
  const pending = readOAuthPending(id);
  if (pending?.operatorId === operator.id) clearOAuthPending(id);
  redirect('/conta');
}

export async function refreshFacebookAccounts() {
  const { operator, settings, workspace } = await requirePanel();
  const connection = getStore().read((db) =>
    canConnectNumber(db, operator, workspace.id)
      ? (db.facebookConnections ?? []).find(
          (item) =>
            item.operatorId === operator.id &&
            item.workspaceId === workspace.id
        )
      : null
  );
  const config = oauthConfig('facebook', settings.graphVersion);
  if (!config) return finish('erro', 'Configure as credenciais da Meta no servidor');
  if (!connection || new Date(connection.expiresAt).getTime() <= Date.now()) {
    return finish('erro', 'A autorização do Facebook expirou. Conecte com o Facebook novamente.');
  }

  let pendingId = '';
  let error = '';
  try {
    const userToken = decryptSecret(connection.accessTokenEnc);
    const options = await facebookAccountsFromToken(config, userToken);
    if (!options.length) {
      throw new Error('Nenhuma conta profissional do Instagram foi encontrada');
    }
    const grantedScopes = await facebookGrantedScopes(config, userToken);
    pendingId = crypto.randomUUID();
    saveOAuthPending({
      grantedScopes,
      id: pendingId,
      operatorId: operator.id,
      accountId: settings.id,
      workspaceId: workspace.id,
      appId: config.appId,
      appSecret: config.appSecret,
      loginHost: 'facebook',
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      options,
      userToken,
      userTokenExpiresAt: connection.expiresAt,
    });
  } catch (err) {
    error = messageOf(err);
  }
  if (error) finish('erro', error);
  finish('pick', pendingId);
}

export async function removeAccountAction(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  const accountId = String(formData.get('accountId') ?? '');
  const allowed = getStore().read((db) => {
    const row = db.settings.find((item) => item.id === accountId);
    return Boolean(
      row &&
        row.workspaceId === workspace.id &&
        canConnectNumber(db, operator, workspace.id)
    );
  });
  if (!allowed) return finish('erro', 'Você não pode remover esta conta');

  let error = '';
  let result = '';
  try {
    await disconnectNumber(workspace.id, accountId);
    result = await getStore().transaction((db) =>
      removeInstagramAccount(db, operator, accountId, new Date().toISOString())
    );
  } catch (err) {
    error = messageOf(err);
  }
  if (error) finish('erro', error);
  await syncSession(
    operator.id,
    workspace.id,
    settings.id === accountId ? null : settings.id
  );
  revalidatePath('/', 'layout');
  finish(
    'aviso',
    result === 'archived'
      ? 'Conta removida. O histórico foi preservado.'
      : 'Conta removida.'
  );
}

export async function moveAccountAction(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  const accountId = String(formData.get('accountId') ?? '');
  const target = String(formData.get('workspaceId') ?? '');
  let error = '';
  try {
    await getStore().transaction((db) => {
      const row = db.settings.find((item) => item.id === accountId);
      if (!row || row.workspaceId !== workspace.id) {
        throw new Error('Conta não encontrada neste workspace');
      }
      moveInstagramAccount(db, operator, accountId, target, new Date().toISOString());
    });
  } catch (err) {
    error = messageOf(err);
  }
  if (error) finish('erro', error);
  await syncSession(operator.id, workspace.id, settings.id);
  revalidatePath('/', 'layout');
  finish('aviso', 'Conta movida para outro workspace.');
}

export async function retryWebhookAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const accountId = String(formData.get('accountId') ?? '');
  const allowed = getStore().read(
    (db) =>
      canConnectNumber(db, operator, workspace.id) &&
      db.settings.some(
        (item) =>
          item.id === accountId &&
          item.workspaceId === workspace.id &&
          !item.archivedAt
      )
  );
  if (!allowed) return finish('erro', 'Você não pode alterar esta conta');
  await subscribeAccountWebhook(getStore(), accountId);
  revalidatePath('/conta');
  const status = getStore().read(
    (db) => db.settings.find((item) => item.id === accountId)?.webhookStatus
  );
  if (status === 'subscribed') finish('aviso', 'Recebimento de comentários e mensagens ativado.');
  finish('erro', 'Não foi possível ativar o recebimento de eventos da Meta.');
}
