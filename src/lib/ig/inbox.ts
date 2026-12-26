import { rememberContact } from './contact';
import type { IgStore } from './store';
import type {
  Conversation,
  Database,
  IgMessagingClient,
  InboxMessage,
  InboxNote,
} from './types';

const WINDOW_MS = 24 * 60 * 60 * 1000;

function id(): string {
  return crypto.randomUUID();
}

export function conversationsInWorkspace(
  db: Database,
  workspaceId: string
): Array<Conversation & { preview: string; username: string }> {
  return (db.conversations ?? [])
    .filter((item) => item.workspaceId === workspaceId)
    .slice()
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
    .map((conversation) => {
      const last = [...(db.messages ?? [])]
        .reverse()
        .find((item) => item.conversationId === conversation.id);
      const person = (db.contacts ?? []).find(
        (item) => item.id === conversation.contactId
      );
      return {
        ...conversation,
        preview: last?.text || '',
        username: person?.username || person?.igsid || '',
      };
    });
}

export function recordInboundDirect(
  db: Database,
  input: {
    accountId: string;
    senderId: string;
    username: string;
    text: string;
    mid: string;
    now: string;
  }
): Conversation | null {
  const account = db.settings.find((item) => item.id === input.accountId);
  if (!account?.workspaceId) return null;
  db.conversations = db.conversations ?? [];
  db.messages = db.messages ?? [];
  if (db.messages.some((item) => item.mid === input.mid && item.mid)) {
    return (
      db.conversations.find(
        (item) =>
          item.accountId === input.accountId &&
          item.contactId &&
          db.contacts.find((person) => person.id === item.contactId)?.igsid ===
            input.senderId
      ) ?? null
    );
  }
  const contact = rememberContact(db, {
    workspaceId: account.workspaceId,
    accountId: account.id,
    igsid: input.senderId,
    username: input.username,
    kind: 'dm',
    eventId: null,
    automationId: null,
    text: input.text,
    now: input.now,
  });
  if (!contact) return null;
  let conversation = db.conversations.find(
    (item) =>
      item.workspaceId === account.workspaceId &&
      item.accountId === account.id &&
      item.contactId === contact.id
  );
  if (!conversation) {
    conversation = {
      id: id(),
      workspaceId: account.workspaceId,
      accountId: account.id,
      contactId: contact.id,
      channel: 'instagram',
      status: 'open',
      assigneeId: null,
      labels: [],
      lastMessageAt: input.now,
      windowExpiresAt: new Date(
        new Date(input.now).getTime() + WINDOW_MS
      ).toISOString(),
      createdAt: input.now,
    };
    db.conversations.push(conversation);
  } else {
    conversation.status = 'open';
    conversation.lastMessageAt = input.now;
    conversation.windowExpiresAt = new Date(
      new Date(input.now).getTime() + WINDOW_MS
    ).toISOString();
  }
  db.messages.push({
    id: id(),
    conversationId: conversation.id,
    workspaceId: account.workspaceId,
    direction: 'in',
    text: input.text,
    mid: input.mid,
    operatorId: null,
    createdAt: input.now,
  });
  return conversation;
}

export async function receiveDirectMessage(
  store: IgStore,
  input: {
    accountId: string;
    senderId: string;
    username: string;
    text: string;
    mid: string;
    now: Date;
  }
): Promise<Conversation | null> {
  return store.transaction((db) =>
    recordInboundDirect(db, { ...input, now: input.now.toISOString() })
  );
}

export async function replyToConversation(
  store: IgStore,
  input: {
    conversationId: string;
    operatorId: string;
    text: string;
    now: Date;
    client: IgMessagingClient;
  }
): Promise<{ ok: boolean; error?: string }> {
  const snapshot = store.read((db) => {
    const conversation =
      db.conversations.find((item) => item.id === input.conversationId) ?? null;
    const account = conversation
      ? db.settings.find((item) => item.id === conversation.accountId) ?? null
      : null;
    const contact = conversation
      ? db.contacts.find((item) => item.id === conversation.contactId) ?? null
      : null;
    return { conversation, account, contact };
  });
  if (!snapshot.conversation || !snapshot.account || !snapshot.contact) {
    return { ok: false, error: 'conversa' };
  }
  if (
    snapshot.conversation.windowExpiresAt &&
    snapshot.conversation.windowExpiresAt < input.now.toISOString()
  ) {
    return { ok: false, error: 'janela' };
  }
  const sent = await input.client.sendTextMessage(
    snapshot.account.igUserId,
    snapshot.contact.igsid,
    input.text
  );
  await store.transaction((db) => {
    const conversation = db.conversations.find(
      (item) => item.id === input.conversationId
    );
    if (!conversation) return;
    db.messages.push({
      id: id(),
      conversationId: conversation.id,
      workspaceId: conversation.workspaceId,
      direction: 'out',
      text: input.text,
      mid: sent.messageId,
      operatorId: input.operatorId,
      createdAt: input.now.toISOString(),
    });
    conversation.lastMessageAt = input.now.toISOString();
  });
  return { ok: true };
}

export function assignConversation(
  db: Database,
  conversationId: string,
  operatorId: string | null
): void {
  const conversation = db.conversations.find((item) => item.id === conversationId);
  if (conversation) conversation.assigneeId = operatorId;
}

export function addConversationNote(
  db: Database,
  input: {
    conversationId: string;
    operatorId: string;
    body: string;
    now: string;
  }
): InboxNote | null {
  const conversation = db.conversations.find(
    (item) => item.id === input.conversationId
  );
  if (!conversation) return null;
  db.notes = db.notes ?? [];
  const note: InboxNote = {
    id: id(),
    conversationId: conversation.id,
    workspaceId: conversation.workspaceId,
    operatorId: input.operatorId,
    body: input.body,
    createdAt: input.now,
  };
  db.notes.push(note);
  return note;
}

export function labelConversation(
  db: Database,
  conversationId: string,
  label: string
): void {
  const conversation = db.conversations.find((item) => item.id === conversationId);
  if (!conversation) return;
  const clean = label.trim().slice(0, 40);
  if (!clean) return;
  if (!conversation.labels.includes(clean)) conversation.labels.push(clean);
}

export function messagesOf(
  db: Database,
  conversationId: string
): InboxMessage[] {
  return (db.messages ?? [])
    .filter((item) => item.conversationId === conversationId)
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function notesOf(db: Database, conversationId: string): InboxNote[] {
  return (db.notes ?? [])
    .filter((item) => item.conversationId === conversationId)
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
