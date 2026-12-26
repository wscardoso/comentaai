import crypto from 'node:crypto';

import type { ConnectedAccount } from './oauth';
import { encryptSecret } from './secrets';
import type { Database, LoginHost, Operator, Settings } from './types';
import { canConnectNumber } from './workspace';

export function blankAccount(
  db: Database,
  operatorId: string,
  workspaceId: string,
  now: string
): Settings {
  return {
    id: crypto.randomUUID(),
    operatorId,
    workspaceId,
    sandbox: true,
    panelTitle: db.platformName || 'ComentaAI',
    accountName: 'Nova conta',
    igUsername: '',
    igUserId: '',
    pageId: '',
    graphVersion: 'v23.0',
    loginHost: 'facebook',
    appId: '',
    appSecretEnc: null,
    verifyToken: `ig_${crypto.randomBytes(16).toString('hex')}`,
    accessTokenEnc: null,
    baselineReached: 0,
    createdAt: now,
    updatedAt: now,
    placeholder: true,
  };
}

export function accountHasData(db: Database, accountId: string): boolean {
  for (const [key, value] of Object.entries(db)) {
    if (key === 'settings' || !Array.isArray(value)) continue;
    if (
      value.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item as { accountId?: unknown }).accountId === accountId
      )
    ) {
      return true;
    }
  }
  return false;
}

function reusable(db: Database, account: Settings): boolean {
  if (account.archivedAt || !account.sandbox || account.accessTokenEnc)
    return false;
  if (account.placeholder) return !accountHasData(db, account.id);
  return !account.igUserId && !accountHasData(db, account.id);
}

function ensureWorkspaceAccount(
  db: Database,
  operator: Operator,
  workspaceId: string,
  now: string
): void {
  if (
    !db.settings.some(
      (item) => item.workspaceId === workspaceId && !item.archivedAt
    )
  ) {
    db.settings.push(blankAccount(db, operator.id, workspaceId, now));
  }
}

function removeUnusedPlaceholders(db: Database, workspaceId: string): void {
  const active = db.settings.filter(
    (item) => item.workspaceId === workspaceId && !item.archivedAt
  );
  if (!active.some((item) => !item.placeholder)) return;
  db.settings = db.settings.filter(
    (item) =>
      !(
        item.workspaceId === workspaceId &&
        item.placeholder &&
        !accountHasData(db, item.id)
      )
  );
}

export function findInstagramAccount(
  db: Database,
  igUserId: string
): Settings | undefined {
  return (
    db.settings.find(
      (item) => !item.sandbox && !item.archivedAt && item.igUserId === igUserId
    ) ??
    db.settings.find(
      (item) => Boolean(item.archivedAt) && item.igUserId === igUserId
    )
  );
}

export function importInstagramAccounts(
  db: Database,
  input: {
    operator: Operator;
    options: { connected: ConnectedAccount; workspaceId: string }[];
    loginHost: LoginHost;
    appId: string;
    appSecret: string;
    now: string;
    grantedScopes?: string[];
    preferredAccountId?: string;
  }
): Settings[] {
  const { operator, now } = input;
  if (!input.options.length) throw new Error('Selecione pelo menos uma conta');

  const seen = new Set<string>();
  for (const { connected, workspaceId } of input.options) {
    if (!canConnectNumber(db, operator, workspaceId)) {
      throw new Error('Seu papel não conecta conta neste workspace');
    }
    if (seen.has(connected.igUserId)) {
      throw new Error('A mesma conta foi selecionada mais de uma vez');
    }
    seen.add(connected.igUserId);
    const existing = findInstagramAccount(db, connected.igUserId);
    if (existing && existing.workspaceId !== workspaceId) {
      const name =
        canConnectNumber(db, operator, existing.workspaceId)
          ? db.workspaces.find((w) => w.id === existing.workspaceId)?.name
          : null;
      throw new Error(
        `@${connected.igUsername || connected.igUserId} já está em outro workspace${name ? ` (${name})` : ''}`
      );
    }
  }

  const result: Settings[] = [];
  for (const { connected, workspaceId } of input.options) {
    let row = findInstagramAccount(db, connected.igUserId);
    if (!row) {
      const workspaceAccounts = db.settings.filter(
        (item) => item.workspaceId === workspaceId && !item.archivedAt
      );
      row =
        workspaceAccounts.find(
          (item) => item.placeholder && reusable(db, item)
        ) ??
        (workspaceAccounts.length === 1 && reusable(db, workspaceAccounts[0]!)
          ? workspaceAccounts[0]
          : undefined);
    }
    if (!row) {
      row = blankAccount(db, operator.id, workspaceId, now);
      db.settings.push(row);
    }
    row.loginHost = input.loginHost;
    row.igUserId = connected.igUserId;
    row.igUsername = connected.igUsername;
    row.accountName = connected.accountName || row.accountName;
    row.pageId = connected.pageId;
    row.appId = input.appId;
    row.accessTokenEnc = encryptSecret(connected.accessToken);
    row.appSecretEnc = encryptSecret(input.appSecret);
    row.sandbox = false;
    row.placeholder = false;
    row.archivedAt = null;
    row.updatedAt = now;
    if (input.grantedScopes) row.grantedScopes = input.grantedScopes;
    result.push(row);
  }
  for (const workspaceId of new Set(result.map((row) => row.workspaceId))) {
    removeUnusedPlaceholders(db, workspaceId);
  }
  return result;
}

export function removeInstagramAccount(
  db: Database,
  operator: Operator,
  accountId: string,
  now: string
): 'deleted' | 'archived' {
  const row = db.settings.find((item) => item.id === accountId);
  if (!row || !canConnectNumber(db, operator, row.workspaceId)) {
    throw new Error('Você não pode remover esta conta');
  }
  let result: 'deleted' | 'archived';
  if (!accountHasData(db, accountId)) {
    db.settings = db.settings.filter((item) => item.id !== accountId);
    result = 'deleted';
  } else {
    row.archivedAt = now;
    row.accessTokenEnc = null;
    row.appSecretEnc = null;
    row.webhookStatus = null;
    row.webhookError = null;
    row.updatedAt = now;
    for (const post of db.posts) {
      if (post.accountId === accountId && post.status === 'scheduled') {
        post.status = 'failed';
        post.error = 'Conta removida do painel';
      }
    }
    for (const automation of db.automations) {
      if (automation.accountId === accountId) automation.enabled = false;
    }
    for (const launch of db.launches) {
      if (launch.accountId === accountId && launch.status === 'active') {
        launch.status = 'paused';
        launch.updatedAt = now;
      }
    }
    for (const number of db.whatsappNumbers ?? []) {
      if (number.accountId === accountId) {
        number.sessionEnc = null;
        number.pairingCode = null;
        number.status = 'disconnected';
        number.updatedAt = now;
      }
    }
    result = 'archived';
  }
  ensureWorkspaceAccount(db, operator, row.workspaceId, now);
  return result;
}

export function moveInstagramAccount(
  db: Database,
  operator: Operator,
  accountId: string,
  workspaceId: string,
  now: string
): void {
  const row = db.settings.find((item) => item.id === accountId);
  if (
    !row ||
    row.archivedAt ||
    !canConnectNumber(db, operator, row.workspaceId) ||
    !canConnectNumber(db, operator, workspaceId)
  ) {
    throw new Error('Você não pode mover esta conta');
  }
  if (row.workspaceId === workspaceId) return;
  if (accountHasData(db, accountId)) {
    throw new Error(
      'Esta conta tem dados vinculados e permanece no workspace original'
    );
  }
  const previous = row.workspaceId;
  row.workspaceId = workspaceId;
  row.updatedAt = now;
  removeUnusedPlaceholders(db, workspaceId);
  ensureWorkspaceAccount(db, operator, previous, now);
}
