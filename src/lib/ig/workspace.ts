import { blankAccount } from './accounts';
import { funnelOf, installationFunnel } from './funnel';
import type {
  Database,
  InstagramState,
  Operator,
  Settings,
  WhatsAppState,
  Workspace,
  WorkspaceRole,
} from './types';
import { whatsappState } from '../wa/whatsapp';
import { seedWorkspaceAccount } from './seed';

export type DateRange = {
  from: string;
  to: string;
};

export type InstallationMetrics = {
  activeWorkspaces: number;
  members: number;
  people: number;
  activeLaunches: number;
  openConversations: number;
  comments: number;
  dms: number;
  clicks: number;
  groupEntries: number;
  instagramConnected: number;
  whatsappConnected: number;
  demoAccounts: number;
  accountsWithoutToken: number;
  lastActivity: string | null;
};

export type WorkspaceRow = {
  id: string;
  name: string;
  ownerName: string;
  status: Workspace['status'];
  instagram: InstagramState;
  whatsapp: WhatsAppState;
  whatsappAlert: boolean;
  members: number;
  people: number;
  activeLaunches: number;
  openConversations: number;
  comments: number;
  dms: number;
  clicks: number;
  groupEntries: number;
  lastActivity: string | null;
};

export function canOpenOrchestration(operator: Operator): boolean {
  return operator.role === 'admin';
}

export function membershipOf(
  db: Database,
  operatorId: string,
  workspaceId: string
) {
  return (
    db.members.find(
      (item) =>
        item.operatorId === operatorId && item.workspaceId === workspaceId
    ) ?? null
  );
}

export function canAccessWorkspace(
  db: Database,
  operator: Operator,
  workspaceId: string
): boolean {
  if (!db.workspaces.some((item) => item.id === workspaceId)) return false;
  if (canOpenOrchestration(operator)) return true;
  return Boolean(membershipOf(db, operator.id, workspaceId));
}

export function workspacesVisibleTo(db: Database, operator: Operator): Workspace[] {
  if (canOpenOrchestration(operator)) return db.workspaces.slice();
  const ids = new Set(
    db.members
      .filter((item) => item.operatorId === operator.id)
      .map((item) => item.workspaceId)
  );
  return db.workspaces.filter((item) => ids.has(item.id));
}

export function defaultWorkspaceId(
  db: Database,
  operator: Operator
): string | null {
  const visible = workspacesVisibleTo(db, operator);
  const owned = visible.find((item) => item.ownerId === operator.id);
  return owned?.id || visible[0]?.id || null;
}

export function accountsVisibleTo(
  db: Database,
  operator: Operator,
  workspaceId: string
): Settings[] {
  if (!canAccessWorkspace(db, operator, workspaceId)) return [];
  return db.settings.filter(
    (item) => item.workspaceId === workspaceId && !item.archivedAt
  );
}

export function canManageTeam(
  db: Database,
  operator: Operator,
  workspaceId: string
): boolean {
  if (canOpenOrchestration(operator)) return true;
  const member = membershipOf(db, operator.id, workspaceId);
  return member?.role === 'owner' || member?.role === 'manager';
}

function workspaceRoleOf(
  db: Database,
  operator: Operator,
  workspaceId: string
) {
  if (canOpenOrchestration(operator)) return 'owner';
  return membershipOf(db, operator.id, workspaceId)?.role ?? null;
}

export function canCreateLaunch(
  db: Database,
  operator: Operator,
  workspaceId: string
): boolean {
  const role = workspaceRoleOf(db, operator, workspaceId);
  return role === 'owner' || role === 'manager';
}

export function canConnectNumber(
  db: Database,
  operator: Operator,
  workspaceId: string
): boolean {
  return canCreateLaunch(db, operator, workspaceId);
}

export function canReplyInbox(
  db: Database,
  operator: Operator,
  workspaceId: string
): boolean {
  const role = workspaceRoleOf(db, operator, workspaceId);
  return role === 'owner' || role === 'manager' || role === 'agent';
}

export function joinWorkspace(
  db: Database,
  operator: Operator,
  workspaceId: string,
  role: WorkspaceRole,
  now: string
): void {
  if (!db.operators.some((item) => item.id === operator.id)) {
    db.operators.push(operator);
  }
  const existing = membershipOf(db, operator.id, workspaceId);
  if (existing) {
    existing.role = role;
    return;
  }
  db.members.push({
    workspaceId,
    operatorId: operator.id,
    role,
    createdAt: now,
  });
}

export function provisionOperator(
  db: Database,
  operator: Operator,
  now: string
): { workspaceId: string; accountId: string } {
  const existing = defaultWorkspaceId(db, operator);
  if (existing) {
    const accountId =
      db.settings.find((item) => item.workspaceId === existing && !item.archivedAt)?.id ?? '';
    return { workspaceId: existing, accountId };
  }
  const workspace = createWorkspace(db, {
    name: operator.name || 'Workspace',
    ownerId: operator.id,
    now,
  });
  const accountId =
    db.settings.find((item) => item.workspaceId === workspace.id && !item.archivedAt)?.id ?? '';
  return { workspaceId: workspace.id, accountId };
}

export function createWorkspace(
  db: Database,
  input: {
    name: string;
    ownerId: string;
    now: string;
    id?: string;
    clean?: boolean;
  }
): Workspace {
  const workspace: Workspace = {
    id: input.id || `ws_${crypto.randomUUID()}`,
    name: input.name.trim().slice(0, 80) || 'Workspace',
    status: 'active',
    ownerId: input.ownerId,
    createdAt: input.now,
    updatedAt: input.now,
  };
  db.workspaces.push(workspace);
  db.members.push({
    workspaceId: workspace.id,
    operatorId: input.ownerId,
    role: 'owner',
    createdAt: input.now,
  });
  const owner = db.operators.find((item) => item.id === input.ownerId);
  if (owner && input.clean) {
    db.settings.push(blankAccount(db, owner.id, workspace.id, input.now));
  } else if (owner) {
    seedWorkspaceAccount(db, owner, workspace.id, input.now);
  }
  return workspace;
}

export function renameWorkspace(
  db: Database,
  input: {
    operator: Operator;
    workspaceId: string;
    name: string;
    now: string;
  }
): string | null {
  const workspace = db.workspaces.find((item) => item.id === input.workspaceId);
  if (!workspace) return 'Workspace não encontrado';
  if (!canManageTeam(db, input.operator, workspace.id)) {
    return 'Só o dono ou o gestor pode renomear este workspace';
  }
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) {
    return 'O nome do workspace deve ter entre 2 e 80 caracteres';
  }
  workspace.name = name;
  workspace.updatedAt = input.now;
  return null;
}

export function acceptWorkspaceInvite(
  db: Database,
  input: {
    operator: Operator;
    workspaceId: string;
    role: WorkspaceRole;
    now: string;
  }
): { accountId: string | null; workspaceId: string } {
  joinWorkspace(db, input.operator, input.workspaceId, input.role, input.now);
  const accountId =
    db.settings.find((item) => item.workspaceId === input.workspaceId && !item.archivedAt)?.id ??
    null;
  return { accountId, workspaceId: input.workspaceId };
}

function inRange(iso: string | null | undefined, range: DateRange): boolean {
  if (!iso) return false;
  return iso >= range.from && iso <= range.to;
}

function accountState(accounts: Settings[]): InstagramState {
  if (accounts.some((item) => !item.sandbox && item.accessTokenEnc)) {
    return 'connected';
  }
  if (accounts.some((item) => item.sandbox)) return 'demo';
  if (accounts.some((item) => !item.sandbox && !item.accessTokenEnc)) {
    return 'missing_token';
  }
  return 'none';
}

function latestActivity(db: Database, workspaceId: string, range?: DateRange): string | null {
  const accountIds = new Set(
    db.settings
      .filter((item) => item.workspaceId === workspaceId)
      .map((item) => item.id)
  );
  const stamps = [
    ...db.workspaces
      .filter((item) => item.id === workspaceId)
      .map((item) => item.updatedAt),
    ...db.settings
      .filter((item) => item.workspaceId === workspaceId)
      .map((item) => item.updatedAt),
    ...db.events
      .filter((item) => accountIds.has(item.accountId))
      .map((item) => item.createdAt),
    ...db.clicks
      .filter((item) => accountIds.has(item.accountId))
      .map((item) => item.createdAt),
    ...db.posts
      .filter((item) => accountIds.has(item.accountId))
      .map((item) => item.publishedAt || item.scheduledAt),
  ].filter((item): item is string => Boolean(item));
  const filtered = range ? stamps.filter((item) => inRange(item, range)) : stamps;
  const pool = filtered.length ? filtered : range ? [] : stamps;
  if (!pool.length) return null;
  return pool.slice().sort().at(-1) ?? null;
}

export function installationMetrics(
  db: Database,
  range: DateRange
): InstallationMetrics {
  const last = db.workspaces
    .map((item) => latestActivity(db, item.id, range) || latestActivity(db, item.id))
    .filter((item): item is string => Boolean(item))
    .sort()
    .at(-1);
  const funnel = installationFunnel(db, range);
  return {
    activeWorkspaces: db.workspaces.filter((item) => item.status === 'active')
      .length,
    members: db.members.length,
    people: (db.contacts ?? []).length,
    activeLaunches: (db.launches ?? []).filter((item) => item.status === 'active')
      .length,
    openConversations: (db.conversations ?? []).filter(
      (item) => item.status === 'open'
    ).length,
    comments: funnel.comments,
    dms: funnel.dms,
    clicks: funnel.clicks,
    groupEntries: funnel.entries,
    instagramConnected: db.settings.filter(
      (item) => !item.sandbox && item.accessTokenEnc
    ).length,
    whatsappConnected: (db.whatsappNumbers ?? []).filter(
      (item) => item.status === 'connected'
    ).length,
    demoAccounts: db.settings.filter((item) => item.sandbox).length,
    accountsWithoutToken: db.settings.filter(
      (item) => !item.sandbox && !item.accessTokenEnc
    ).length,
    lastActivity: last ?? null,
  };
}

export function workspaceRows(
  db: Database,
  input: DateRange & { search?: string }
): WorkspaceRow[] {
  const search = input.search?.trim().toLowerCase() ?? '';
  return db.workspaces
    .map((workspace) => {
      const owner = db.operators.find((item) => item.id === workspace.ownerId);
      const accounts = db.settings.filter(
        (item) => item.workspaceId === workspace.id
      );
      const funnel = funnelOf(db, {
        workspaceId: workspace.id,
        range: input,
      });
      return {
        id: workspace.id,
        name: workspace.name,
        ownerName: owner?.name || '',
        status: workspace.status,
        instagram: accountState(accounts),
        whatsapp: whatsappState(db, workspace.id),
        whatsappAlert: (db.whatsappNumbers ?? []).some(
          (item) =>
            item.workspaceId === workspace.id &&
            item.status !== 'connected' &&
            Boolean(item.sessionEnc || item.lastError)
        ),
        members: db.members.filter((item) => item.workspaceId === workspace.id)
          .length,
        people: (db.contacts ?? []).filter(
          (item) => item.workspaceId === workspace.id
        ).length,
        activeLaunches: (db.launches ?? []).filter(
          (item) =>
            item.workspaceId === workspace.id && item.status === 'active'
        ).length,
        openConversations: (db.conversations ?? []).filter(
          (item) =>
            item.workspaceId === workspace.id && item.status === 'open'
        ).length,
        comments: funnel.comments,
        dms: funnel.dms,
        clicks: funnel.clicks,
        groupEntries: funnel.entries,
        lastActivity:
          latestActivity(db, workspace.id, input) ||
          latestActivity(db, workspace.id),
      };
    })
    .filter((row) => {
      if (!search) return true;
      const workspace = db.workspaces.find((item) => item.id === row.id);
      const accounts = db.settings.filter(
        (item) => item.workspaceId === row.id
      );
      const haystack = [
        row.name,
        row.ownerName,
        workspace?.id,
        ...accounts.map((item) => item.accountName),
        ...accounts.map((item) => item.igUsername),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(search);
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function whatsappLabel(state: WhatsAppState): string {
  if (state === 'connected') return 'Ligado';
  if (state === 'disconnected') return 'Desconectado';
  return 'Sem número';
}

export function instagramLabel(state: InstagramState): string {
  if (state === 'connected') return 'Ligado';
  if (state === 'demo') return 'Demonstração';
  if (state === 'missing_token') return 'Sem token';
  return 'Sem conta';
}

export function statusLabel(status: Workspace['status']): string {
  if (status === 'paused') return 'Pausado';
  if (status === 'setup') return 'Implantação';
  return 'Ativo';
}

export function workspaceRoleLabel(role: WorkspaceRole): string {
  if (role === 'owner') return 'Dono';
  if (role === 'manager') return 'Gestor';
  if (role === 'viewer') return 'Leitura';
  return 'Atendente';
}
