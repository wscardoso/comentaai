import type {
  CommentEvent,
  Contact,
  ContactEvent,
  ContactEventKind,
  Database,
} from './types';

function id(): string {
  return crypto.randomUUID();
}

export function contactsInWorkspace(
  db: Database,
  workspaceId: string
): Contact[] {
  return (db.contacts ?? [])
    .filter((item) => item.workspaceId === workspaceId)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function timelineOf(db: Database, contactId: string): ContactEvent[] {
  return (db.contactEvents ?? [])
    .filter((item) => item.contactId === contactId)
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function rememberContact(
  db: Database,
  input: {
    workspaceId: string;
    accountId: string;
    igsid: string;
    username: string;
    kind: ContactEventKind;
    eventId: string | null;
    automationId: string | null;
    text: string;
    now: string;
  }
): Contact | null {
  if (!input.workspaceId || !input.igsid) return null;
  let contact = db.contacts.find(
    (item) =>
      item.workspaceId === input.workspaceId && item.igsid === input.igsid
  );
  if (!contact) {
    contact = {
      id: id(),
      workspaceId: input.workspaceId,
      accountId: input.accountId,
      igsid: input.igsid,
      username: input.username,
      waJid: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    db.contacts.push(contact);
  } else {
    contact.username = input.username || contact.username;
    contact.accountId = input.accountId;
    contact.updatedAt = input.now;
  }
  db.contactEvents.push({
    id: id(),
    contactId: contact.id,
    workspaceId: input.workspaceId,
    accountId: input.accountId,
    kind: input.kind,
    eventId: input.eventId,
    automationId: input.automationId,
    text: input.text,
    createdAt: input.now,
  });
  return contact;
}

export function rememberCommentEvent(db: Database, event: CommentEvent): void {
  if (event.reason === 'proprio_comentario') return;
  const account = db.settings.find((item) => item.id === event.accountId);
  if (!account?.workspaceId) return;
  const kind: ContactEventKind =
    event.outcome === 'sent'
      ? 'dm'
      : event.outcome === 'gate'
        ? 'gate'
        : event.outcome === 'skipped'
          ? 'skip'
          : 'comment';
  rememberContact(db, {
    workspaceId: account.workspaceId,
    accountId: event.accountId,
    igsid: event.commenterId,
    username: event.username,
    kind: 'comment',
    eventId: event.id,
    automationId: event.automationId,
    text: event.text,
    now: event.createdAt,
  });
  if (kind !== 'comment' && kind !== 'skip') {
    rememberContact(db, {
      workspaceId: account.workspaceId,
      accountId: event.accountId,
      igsid: event.commenterId,
      username: event.username,
      kind,
      eventId: event.id,
      automationId: event.automationId,
      text: event.dmBody || event.reason || event.outcome,
      now: event.createdAt,
    });
  }
}

export function rememberClick(
  db: Database,
  input: {
    accountId: string;
    automationId: string;
    code: string;
    now: string;
  }
): void {
  const event = db.events.find((item) => item.trackingCode === input.code);
  const gate = db.gates.find((item) => item.trackingCode === input.code);
  const thread = db.agentThreads.find((item) => item.trackingCode === input.code);
  const igsid = event?.commenterId || gate?.commenterId || thread?.commenterId;
  const username = event?.username || gate?.username || thread?.username || '';
  const account = db.settings.find((item) => item.id === input.accountId);
  if (!igsid || !account?.workspaceId) return;
  rememberContact(db, {
    workspaceId: account.workspaceId,
    accountId: input.accountId,
    igsid,
    username,
    kind: 'click',
    eventId: event?.id ?? null,
    automationId: input.automationId,
    text: input.code,
    now: input.now,
  });
}

export function contactFromTracking(
  db: Database,
  code: string
): Contact | null {
  const event = db.events.find((item) => item.trackingCode === code);
  const gate = db.gates.find((item) => item.trackingCode === code);
  const thread = db.agentThreads.find((item) => item.trackingCode === code);
  const igsid = event?.commenterId || gate?.commenterId || thread?.commenterId;
  const accountId = event?.accountId || gate?.accountId || thread?.accountId;
  const account = accountId
    ? db.settings.find((item) => item.id === accountId)
    : undefined;
  if (!igsid || !account?.workspaceId) return null;
  return (
    db.contacts.find(
      (item) =>
        item.workspaceId === account.workspaceId && item.igsid === igsid
    ) ?? null
  );
}

export function backfillContacts(db: Database): void {
  if ((db.contacts ?? []).length || (db.contactEvents ?? []).length) return;
  db.contacts = db.contacts ?? [];
  db.contactEvents = db.contactEvents ?? [];
  for (const event of db.events) rememberCommentEvent(db, event);
  for (const click of db.clicks) {
    rememberClick(db, {
      accountId: click.accountId,
      automationId: click.automationId,
      code: click.code,
      now: click.createdAt,
    });
  }
}
