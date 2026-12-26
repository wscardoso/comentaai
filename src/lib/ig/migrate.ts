import type {
  AgentThread,
  Automation,
  Click,
  CommentEvent,
  Database,
  DmFormat,
  FollowGate,
  InboundMid,
  Invite,
  MediaKind,
  OpeningQuestion,
  Operator,
  OperatorRole,
  ScheduledPost,
  Settings,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceStatus,
} from './types';

import { backfillContacts } from './contact';

function dmFormatOf(value: unknown): DmFormat {
  return value === 'button' ||
    value === 'quick_reply' ||
    value === 'card' ||
    value === 'text'
    ? value
    : 'text';
}

function mediaKindOf(value: unknown): MediaKind {
  return value === 'carousel' ||
    value === 'reel' ||
    value === 'story' ||
    value === 'image'
    ? value
    : 'image';
}

export const DEFAULT_PLATFORM_NAME = 'ComentaAI';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function roleOf(value: unknown, fallback: OperatorRole = 'member'): OperatorRole {
  return value === 'admin' || value === 'member' ? value : fallback;
}

function workspaceRoleOf(
  value: unknown,
  fallback: WorkspaceRole = 'agent'
): WorkspaceRole {
  return value === 'owner' ||
    value === 'manager' ||
    value === 'agent' ||
    value === 'viewer'
    ? value
    : fallback;
}

function workspaceStatusOf(value: unknown): WorkspaceStatus {
  return value === 'paused' || value === 'setup' || value === 'active'
    ? value
    : 'active';
}

function installationName(raw: Record<string, unknown>): string {
  const named = asString(raw.platformName).trim();
  if (named.length >= 2) return named.slice(0, 80);
  const settings = Array.isArray(raw.settings) ? raw.settings : [];
  for (const item of settings) {
    const row = asRecord(item);
    const title = asString(row?.panelTitle).trim();
    if (title.length >= 2) return title.slice(0, 80);
  }
  return DEFAULT_PLATFORM_NAME;
}

function migrateOperator(raw: unknown, index: number): Operator {
  const row = asRecord(raw) ?? {};
  return {
    id: asString(row.id) || `op_${index}`,
    name: asString(row.name) || 'Operador',
    email: asString(row.email).toLowerCase(),
    passwordHash: asString(row.passwordHash),
    role: roleOf(row.role, index === 0 ? 'admin' : 'member'),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

function migrateSettings(raw: unknown, index: number): Settings {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    id: asString(row.id) || operatorId || `acc_${index}`,
    operatorId,
    workspaceId: asString(row.workspaceId),
    sandbox: asBool(row.sandbox, true),
    panelTitle: asString(row.panelTitle) || DEFAULT_PLATFORM_NAME,
    accountName: asString(row.accountName),
    igUsername: asString(row.igUsername),
    igUserId: asString(row.igUserId),
    pageId: asString(row.pageId),
    graphVersion: asString(row.graphVersion) || 'v23.0',
    loginHost: row.loginHost === 'instagram' ? 'instagram' : 'facebook',
    appId: asString(row.appId),
    appSecretEnc:
      typeof row.appSecretEnc === 'string' ? row.appSecretEnc : null,
    verifyToken: asString(row.verifyToken),
    accessTokenEnc:
      typeof row.accessTokenEnc === 'string' ? row.accessTokenEnc : null,
    baselineReached: asNumber(row.baselineReached),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
    updatedAt: asString(row.updatedAt) || new Date(0).toISOString(),
    ...(row.placeholder === true ? { placeholder: true } : {}),
    ...(typeof row.archivedAt === 'string' && row.archivedAt
      ? { archivedAt: row.archivedAt }
      : {}),
    ...(Array.isArray(row.grantedScopes)
      ? {
          grantedScopes: row.grantedScopes.filter(
            (item): item is string => typeof item === 'string'
          ),
        }
      : {}),
    ...(row.webhookStatus === 'subscribed' || row.webhookStatus === 'failed'
      ? { webhookStatus: row.webhookStatus }
      : {}),
    ...(typeof row.webhookError === 'string'
      ? { webhookError: row.webhookError }
      : {}),
  };
}

function accountIdOf(row: Record<string, unknown>, operatorId: string): string {
  return asString(row.accountId) || operatorId;
}

function migrateAutomation(raw: unknown): Automation {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    name: asString(row.name),
    keyword: asString(row.keyword),
    matchMode: row.matchMode === 'exact' ? 'exact' : 'contains',
    publicReplyTemplate: asString(row.publicReplyTemplate),
    dmTemplate: asString(row.dmTemplate),
    linkUrl: asString(row.linkUrl),
    scope: row.scope === 'one_post' ? 'one_post' : 'all_posts',
    postId: typeof row.postId === 'string' ? row.postId : null,
    followerOnly: asBool(row.followerOnly),
    kind: row.kind === 'agent' ? 'agent' : 'post',
    accent: row.accent === 'black' ? 'black' : 'default',
    dmFormat: dmFormatOf(row.dmFormat),
    buttonTitle: asString(row.buttonTitle) || 'Abrir link',
    cardTitle: asString(row.cardTitle) || 'Seu material',
    cardImageUrl: asString(row.cardImageUrl),
    enabled: asBool(row.enabled, true),
    thumbnailHue: asNumber(row.thumbnailHue),
    disparos: asNumber(row.disparos),
    dmsSent: asNumber(row.dmsSent),
    clicks: asNumber(row.clicks),
    destination:
      row.destination === 'launch' || row.destination === 'whatsapp'
        ? row.destination
        : 'instagram',
    whatsappMessage: asString(row.whatsappMessage),
    launchId: typeof row.launchId === 'string' ? row.launchId : null,
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
    updatedAt: asString(row.updatedAt) || new Date(0).toISOString(),
  };
}

function migrateEvent(raw: unknown): CommentEvent {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    commentId: asString(row.commentId),
    mediaId: typeof row.mediaId === 'string' ? row.mediaId : null,
    commenterId: asString(row.commenterId),
    username: asString(row.username),
    text: asString(row.text),
    automationId:
      typeof row.automationId === 'string' ? row.automationId : null,
    outcome:
      row.outcome === 'sent' ||
      row.outcome === 'gate' ||
      row.outcome === 'skipped' ||
      row.outcome === 'failed'
        ? row.outcome
        : 'skipped',
    reason: typeof row.reason === 'string' ? row.reason : null,
    dmBody: typeof row.dmBody === 'string' ? row.dmBody : null,
    dmFormat:
      row.dmFormat === 'button' ||
      row.dmFormat === 'quick_reply' ||
      row.dmFormat === 'card' ||
      row.dmFormat === 'text'
        ? row.dmFormat
        : null,
    publicReplyBody:
      typeof row.publicReplyBody === 'string' ? row.publicReplyBody : null,
    trackingCode:
      typeof row.trackingCode === 'string' ? row.trackingCode : null,
    messageId: typeof row.messageId === 'string' ? row.messageId : null,
    publicReplyId:
      typeof row.publicReplyId === 'string' ? row.publicReplyId : null,
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

function migrateGate(raw: unknown): FollowGate {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    commenterId: asString(row.commenterId),
    commentId: asString(row.commentId),
    automationId: asString(row.automationId),
    trackingCode: asString(row.trackingCode),
    destinationUrl: asString(row.destinationUrl),
    username: asString(row.username),
    nudgeSent: asBool(row.nudgeSent),
    resolvedAt: typeof row.resolvedAt === 'string' ? row.resolvedAt : null,
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

function migrateClick(raw: unknown): Click {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    automationId: asString(row.automationId),
    code: asString(row.code),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

function migrateQuestion(raw: unknown): OpeningQuestion {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    prompt: asString(row.prompt),
    enabled: asBool(row.enabled, true),
    position: asNumber(row.position),
  };
}

function migratePost(raw: unknown): ScheduledPost {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  const imageUrl = asString(row.imageUrl);
  const imageUrls = Array.isArray(row.imageUrls)
    ? row.imageUrls.filter((item): item is string => typeof item === 'string')
    : imageUrl
      ? [imageUrl]
      : [];
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    caption: asString(row.caption),
    imageUrl,
    imageUrls,
    videoUrl: asString(row.videoUrl),
    mediaKind: mediaKindOf(row.mediaKind),
    scheduledAt: asString(row.scheduledAt) || new Date(0).toISOString(),
    status:
      row.status === 'published' || row.status === 'failed'
        ? row.status
        : 'scheduled',
    error: typeof row.error === 'string' ? row.error : null,
    publishedAt: typeof row.publishedAt === 'string' ? row.publishedAt : null,
    mediaId: typeof row.mediaId === 'string' ? row.mediaId : null,
  };
}

function migrateAgentThread(raw: unknown): AgentThread {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  const answers = Array.isArray(row.answers)
    ? row.answers
        .map((item) => asRecord(item))
        .filter((item): item is Record<string, unknown> => Boolean(item))
        .map((item) => ({
          prompt: asString(item.prompt),
          answer: asString(item.answer),
        }))
    : [];
  return {
    id: asString(row.id),
    operatorId,
    accountId: accountIdOf(row, operatorId),
    automationId: asString(row.automationId),
    commenterId: asString(row.commenterId),
    username: asString(row.username),
    questionIndex: asNumber(row.questionIndex),
    answers,
    trackingCode: asString(row.trackingCode),
    linkSent: asBool(row.linkSent),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
    updatedAt: asString(row.updatedAt) || new Date(0).toISOString(),
  };
}

function migrateWorkspace(raw: unknown, index: number): Workspace {
  const row = asRecord(raw) ?? {};
  return {
    id: asString(row.id) || `ws_${index}`,
    name: asString(row.name) || 'Workspace',
    status: workspaceStatusOf(row.status),
    ownerId: asString(row.ownerId),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
    updatedAt: asString(row.updatedAt) || new Date(0).toISOString(),
  };
}

function migrateMember(raw: unknown): WorkspaceMember {
  const row = asRecord(raw) ?? {};
  return {
    workspaceId: asString(row.workspaceId),
    operatorId: asString(row.operatorId),
    role: workspaceRoleOf(row.role, 'agent'),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

function migrateInvite(raw: unknown): Invite {
  const row = asRecord(raw) ?? {};
  const legacyRole = roleOf(row.role, 'member');
  return {
    id: asString(row.id),
    email: asString(row.email).toLowerCase(),
    role: legacyRole,
    workspaceId: asString(row.workspaceId),
    workspaceRole: workspaceRoleOf(
      row.workspaceRole,
      legacyRole === 'admin' ? 'manager' : 'agent'
    ),
    tokenHash: asString(row.tokenHash),
    invitedBy: asString(row.invitedBy),
    expiresAt: asString(row.expiresAt) || new Date(0).toISOString(),
    acceptedAt: typeof row.acceptedAt === 'string' ? row.acceptedAt : null,
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

function migrateInbound(raw: unknown): InboundMid {
  const row = asRecord(raw) ?? {};
  const operatorId = asString(row.operatorId);
  return {
    operatorId,
    accountId: accountIdOf(row, operatorId),
    mid: asString(row.mid),
    createdAt: asString(row.createdAt) || new Date(0).toISOString(),
  };
}

export function migrateDatabase(raw: unknown): Database {
  const root = asRecord(raw) ?? {};
  const operators = (Array.isArray(root.operators) ? root.operators : []).map(
    migrateOperator
  );
  if (operators.length > 0 && !operators.some((item) => item.role === 'admin')) {
    operators[0].role = 'admin';
  }
  const settings = (Array.isArray(root.settings) ? root.settings : []).map(
    migrateSettings
  );
  const workspaces = (
    Array.isArray(root.workspaces) ? root.workspaces : []
  ).map(migrateWorkspace);
  const members = (Array.isArray(root.members) ? root.members : []).map(
    migrateMember
  );
  const invites = (Array.isArray(root.invites) ? root.invites : []).map(
    migrateInvite
  );

  for (const operator of operators) {
    const owned = workspaces.find((item) => item.ownerId === operator.id);
    const membership = members.find((item) => item.operatorId === operator.id);
    if (owned || membership) continue;
    const account = settings.find((item) => item.operatorId === operator.id);
    const workspace: Workspace = {
      id: `ws_${operator.id}`,
      name: account?.accountName || operator.name || 'Workspace',
      status: 'active',
      ownerId: operator.id,
      createdAt: operator.createdAt,
      updatedAt: account?.updatedAt || operator.createdAt,
    };
    workspaces.push(workspace);
    members.push({
      workspaceId: workspace.id,
      operatorId: operator.id,
      role: 'owner',
      createdAt: operator.createdAt,
    });
  }

  for (const account of settings) {
    if (account.workspaceId) continue;
    const owned = workspaces.find((item) => item.ownerId === account.operatorId);
    const membership = members.find(
      (item) => item.operatorId === account.operatorId
    );
    account.workspaceId = owned?.id || membership?.workspaceId || '';
  }

  for (const invite of invites) {
    if (invite.workspaceId) continue;
    const inviterWorkspace =
      workspaces.find((item) => item.ownerId === invite.invitedBy) ||
      workspaces.find((item) =>
        members.some(
          (member) =>
            member.operatorId === invite.invitedBy &&
            member.workspaceId === item.id
        )
      );
    invite.workspaceId = inviterWorkspace?.id || '';
  }

  const db: Database = {
    version: 1,
    platformName: installationName(root),
    operators,
    workspaces,
    members,
    settings,
    automations: (Array.isArray(root.automations) ? root.automations : []).map(
      migrateAutomation
    ),
    events: (Array.isArray(root.events) ? root.events : []).map(migrateEvent),
    gates: (Array.isArray(root.gates) ? root.gates : []).map(migrateGate),
    agentThreads: (
      Array.isArray(root.agentThreads) ? root.agentThreads : []
    ).map(migrateAgentThread),
    clicks: (Array.isArray(root.clicks) ? root.clicks : []).map(migrateClick),
    questions: (Array.isArray(root.questions) ? root.questions : []).map(
      migrateQuestion
    ),
    posts: (Array.isArray(root.posts) ? root.posts : []).map(migratePost),
    inboundMids: (Array.isArray(root.inboundMids) ? root.inboundMids : []).map(
      migrateInbound
    ),
    invites,
    passwordResets: Array.isArray(root.passwordResets)
      ? (root.passwordResets as Database['passwordResets'])
      : [],
    contacts: Array.isArray(root.contacts)
      ? (root.contacts as Database['contacts']).map((item) => ({
          ...item,
          waJid: typeof item.waJid === 'string' ? item.waJid : null,
        }))
      : [],
    contactEvents: Array.isArray(root.contactEvents)
      ? (root.contactEvents as Database['contactEvents'])
      : [],
    launches: Array.isArray(root.launches)
      ? (root.launches as Database['launches'])
      : [],
    launchGroups: Array.isArray(root.launchGroups)
      ? (root.launchGroups as Database['launchGroups']).map((item) => ({
          ...item,
          waJid: typeof item.waJid === 'string' ? item.waJid : null,
        }))
      : [],
    launchEntries: Array.isArray(root.launchEntries)
      ? (root.launchEntries as Database['launchEntries'])
      : [],
    groupPosts: Array.isArray(root.groupPosts)
      ? (root.groupPosts as Database['groupPosts'])
      : [],
    groupSends: Array.isArray(root.groupSends)
      ? (root.groupSends as Database['groupSends'])
      : [],
    conversations: Array.isArray(root.conversations)
      ? (root.conversations as Database['conversations'])
      : [],
    messages: Array.isArray(root.messages)
      ? (root.messages as Database['messages'])
      : [],
    notes: Array.isArray(root.notes)
      ? (root.notes as Database['notes'])
      : [],
    whatsappNumbers: Array.isArray(root.whatsappNumbers)
      ? (root.whatsappNumbers as Database['whatsappNumbers'])
      : [],
    groupMembers: Array.isArray(root.groupMembers)
      ? (root.groupMembers as Database['groupMembers'])
      : [],
    ...(Array.isArray(root.facebookConnections)
      ? {
          facebookConnections:
            root.facebookConnections as Database['facebookConnections'],
        }
      : {}),
  };
  backfillContacts(db);
  return db;
}
