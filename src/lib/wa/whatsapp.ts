import { occupancyLimit } from '../ig/launch';
import { decryptSecret, encryptSecret } from '../ig/secrets';
import type {
  Contact,
  Database,
  GroupMember,
  Launch,
  LaunchGroup,
  WhatsAppNumber,
  WhatsAppState,
} from '../ig/types';

function id(): string {
  return crypto.randomUUID();
}

export function digitsOf(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function numberInWorkspace(
  db: Database,
  workspaceId: string,
  accountId?: string | null
): WhatsAppNumber | null {
  return (
    (db.whatsappNumbers ?? []).find(
      (item) =>
        item.workspaceId === workspaceId &&
        (accountId ? item.accountId === accountId : !item.accountId)
    ) ?? null
  );
}

export function numberForAccount(
  db: Database,
  workspaceId: string,
  accountId: string
): WhatsAppNumber | null {
  return numberInWorkspace(db, workspaceId, accountId);
}

export function whatsappLink(phone: string, message = ''): string {
  const digits = digitsOf(phone);
  const text = message.trim();
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function whatsappState(
  db: Database,
  workspaceId: string,
  accountId?: string
): WhatsAppState {
  if (!accountId) {
    const rows = (db.whatsappNumbers ?? []).filter(
      (item) => item.workspaceId === workspaceId
    );
    if (!rows.length) return 'none';
    return rows.some((item) => item.status === 'connected')
      ? 'connected'
      : 'disconnected';
  }
  const row = numberInWorkspace(db, workspaceId, accountId);
  if (!row) return 'none';
  if (row.status === 'connected') return 'connected';
  return 'disconnected';
}

export function assignLegacyNumber(
  db: Database,
  workspaceId: string,
  numberId: string,
  accountId: string,
  now: string
): void {
  const row = (db.whatsappNumbers ?? []).find(
    (item) =>
      item.id === numberId && item.workspaceId === workspaceId && !item.accountId
  );
  const account = db.settings.find(
    (item) =>
      item.id === accountId &&
      item.workspaceId === workspaceId &&
      !item.archivedAt
  );
  if (!row || !account) throw new Error('Número ou conta não encontrado');
  if (numberForAccount(db, workspaceId, accountId)) {
    throw new Error('Esta conta já tem um número de WhatsApp');
  }
  row.accountId = accountId;
  row.updatedAt = now;
}

export function upsertWhatsAppNumber(
  db: Database,
  input: { workspaceId: string; accountId?: string; phone: string; now: string }
): WhatsAppNumber {
  db.whatsappNumbers = db.whatsappNumbers ?? [];
  const phone = digitsOf(input.phone);
  const existing = numberInWorkspace(db, input.workspaceId, input.accountId);
  if (input.accountId) {
    const account = db.settings.find(
      (item) =>
        item.id === input.accountId &&
        item.workspaceId === input.workspaceId &&
        !item.archivedAt
    );
    if (!account) throw new Error('Conta não encontrada neste workspace');
    const duplicate = db.whatsappNumbers.find(
      (item) => item.id !== existing?.id && digitsOf(item.phone) === phone
    );
    if (duplicate) {
      throw new Error('Este número já está cadastrado em outra conta');
    }
  }
  if (existing) {
    if (existing.phone !== phone) {
      existing.sessionEnc = null;
      existing.pairingCode = null;
      existing.status = 'disconnected';
    }
    existing.phone = phone;
    existing.updatedAt = input.now;
    return existing;
  }
  const row: WhatsAppNumber = {
    id: id(),
    workspaceId: input.workspaceId,
    ...(input.accountId ? { accountId: input.accountId } : {}),
    phone,
    status: 'pairing',
    sessionEnc: null,
    pairingCode: null,
    lastError: null,
    createdAt: input.now,
    updatedAt: input.now,
  };
  db.whatsappNumbers.push(row);
  return row;
}

export function saveNumberSession(
  db: Database,
  workspaceId: string,
  session: string,
  now: string,
  accountId?: string
): WhatsAppNumber | null {
  const row = numberInWorkspace(db, workspaceId, accountId);
  if (!row) return null;
  row.sessionEnc = encryptSecret(session);
  row.status = 'connected';
  row.pairingCode = null;
  row.lastError = null;
  row.updatedAt = now;
  return row;
}

export function readNumberSession(
  db: Database,
  workspaceId: string,
  accountId?: string
): string | null {
  const row = numberInWorkspace(db, workspaceId, accountId);
  if (!row?.sessionEnc) return null;
  return decryptSecret(row.sessionEnc);
}

export function setPairingCode(
  db: Database,
  workspaceId: string,
  code: string | null,
  now: string,
  accountId?: string
): void {
  const row = numberInWorkspace(db, workspaceId, accountId);
  if (!row) return;
  row.pairingCode = code;
  row.status = 'pairing';
  row.lastError = null;
  row.updatedAt = now;
}

export function markNumberDisconnected(
  db: Database,
  workspaceId: string,
  now: string,
  error: string | null = null,
  accountId?: string
): void {
  const row = numberInWorkspace(db, workspaceId, accountId);
  if (!row) return;
  row.status = 'disconnected';
  row.lastError = error;
  row.updatedAt = now;
}

function launchOf(db: Database, group: LaunchGroup): Launch | null {
  return (db.launches ?? []).find((item) => item.id === group.launchId) ?? null;
}

function refreshQueue(db: Database, launch: Launch, now: string): void {
  const groups = (db.launchGroups ?? []).filter(
    (item) => item.launchId === launch.id
  );
  const open = groups.some((group) => {
    if (group.status !== 'open') return false;
    return group.filled < occupancyLimit(launch, group);
  });
  launch.queueEmpty = !open;
  launch.updatedAt = now;
}

export function applyGroupOccupancy(
  db: Database,
  input: { groupId: string; filled: number; now: string }
): LaunchGroup | null {
  const group = (db.launchGroups ?? []).find((item) => item.id === input.groupId);
  if (!group) return null;
  const launch = launchOf(db, group);
  if (!launch) return null;
  group.filled = Math.max(0, Math.floor(input.filled));
  if (group.status !== 'closed') {
    group.status =
      group.filled >= occupancyLimit(launch, group) ? 'full' : 'open';
  }
  refreshQueue(db, launch, input.now);
  return group;
}

function contactForJoin(
  db: Database,
  group: LaunchGroup,
  phone: string
): Contact | null {
  const jid = `${phone}@s.whatsapp.net`;
  const launch = launchOf(db, group);
  const byJid = (db.contacts ?? []).find(
    (item) =>
      item.workspaceId === group.workspaceId &&
      (!launch || item.accountId === launch.accountId) &&
      item.waJid === jid
  );
  if (byJid) return byJid;
  const joined = new Set(
    (db.groupMembers ?? [])
      .filter(
        (item) =>
          item.groupId === group.id && item.contactId && !item.leftAt
      )
      .map((item) => item.contactId)
  );
  const pending = (db.launchEntries ?? [])
    .filter(
      (item) =>
        item.groupId === group.id &&
        item.contactId &&
        !joined.has(item.contactId)
    )
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const contactId = pending[0]?.contactId;
  if (!contactId) return null;
  return (db.contacts ?? []).find((item) => item.id === contactId) ?? null;
}

function rememberMember(
  db: Database,
  input: {
    group: LaunchGroup;
    phone: string;
    contactId: string | null;
    now: string;
  }
): GroupMember {
  db.groupMembers = db.groupMembers ?? [];
  const existing = db.groupMembers.find(
    (item) => item.groupId === input.group.id && item.phone === input.phone
  );
  if (existing) {
    existing.leftAt = null;
    existing.joinedAt = input.now;
    existing.contactId = input.contactId ?? existing.contactId;
    existing.waJid = `${input.phone}@s.whatsapp.net`;
    return existing;
  }
  const row: GroupMember = {
    id: id(),
    groupId: input.group.id,
    workspaceId: input.group.workspaceId,
    phone: input.phone,
    waJid: `${input.phone}@s.whatsapp.net`,
    contactId: input.contactId,
    joinedAt: input.now,
    leftAt: null,
  };
  db.groupMembers.push(row);
  return row;
}

export function recordGroupJoin(
  db: Database,
  input: { groupId: string; phone: string; now: string }
): GroupMember | null {
  const group = (db.launchGroups ?? []).find((item) => item.id === input.groupId);
  if (!group) return null;
  const phone = digitsOf(input.phone);
  if (!phone) return null;
  const already = (db.groupMembers ?? []).find(
    (item) =>
      item.groupId === group.id && item.phone === phone && !item.leftAt
  );
  if (already) return already;

  const contact = contactForJoin(db, group, phone);
  if (contact) {
    contact.waJid = `${phone}@s.whatsapp.net`;
    contact.updatedAt = input.now;
    db.contactEvents = db.contactEvents ?? [];
    db.contactEvents.push({
      id: id(),
      contactId: contact.id,
      workspaceId: contact.workspaceId,
      accountId: contact.accountId,
      kind: 'join',
      eventId: group.id,
      automationId: null,
      text: 'Entrou no grupo',
      createdAt: input.now,
    });
  }

  const member = rememberMember(db, {
    group,
    phone,
    contactId: contact?.id ?? null,
    now: input.now,
  });
  const live = (db.groupMembers ?? []).filter(
    (item) => item.groupId === group.id && !item.leftAt
  ).length;
  applyGroupOccupancy(db, {
    groupId: group.id,
    filled: live,
    now: input.now,
  });
  return member;
}

export function recordGroupLeave(
  db: Database,
  input: { groupId: string; phone: string; now: string }
): GroupMember | null {
  const group = (db.launchGroups ?? []).find((item) => item.id === input.groupId);
  if (!group) return null;
  const phone = digitsOf(input.phone);
  const member = (db.groupMembers ?? []).find(
    (item) =>
      item.groupId === group.id && item.phone === phone && !item.leftAt
  );
  if (!member) return null;
  member.leftAt = input.now;
  if (member.contactId) {
    const contact = (db.contacts ?? []).find(
      (item) => item.id === member.contactId
    );
    if (contact) {
      db.contactEvents = db.contactEvents ?? [];
      db.contactEvents.push({
        id: id(),
        contactId: contact.id,
        workspaceId: contact.workspaceId,
        accountId: contact.accountId,
        kind: 'leave',
        eventId: group.id,
        automationId: null,
        text: 'Saiu do grupo',
        createdAt: input.now,
      });
    }
  }
  const live = (db.groupMembers ?? []).filter(
    (item) => item.groupId === group.id && !item.leftAt
  ).length;
  applyGroupOccupancy(db, {
    groupId: group.id,
    filled: live,
    now: input.now,
  });
  return member;
}

export function bindGroupJid(
  db: Database,
  groupId: string,
  waJid: string
): void {
  const group = (db.launchGroups ?? []).find((item) => item.id === groupId);
  if (group) group.waJid = waJid;
}

export function inviteCodeOf(inviteUrl: string): string | null {
  try {
    const url = new URL(inviteUrl);
    if (!url.hostname.endsWith('whatsapp.com')) return null;
    const code = url.pathname.replace(/^\//, '').split('/')[0];
    return code || null;
  } catch {
    return null;
  }
}
