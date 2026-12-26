import { describe, expect, it } from 'vitest';

import {
  addConversationNote,
  assignConversation,
  conversationsInWorkspace,
  labelConversation,
  receiveDirectMessage,
  replyToConversation,
} from './inbox';
import { processDirectReply } from './pipeline';
import { emptyDatabase, IgStore } from './store';
import type { IgMessagingClient, Settings } from './types';
import { installationMetrics, workspaceRows } from './workspace';

const NOW = new Date('2026-12-15T15:00:00.000Z');

function settings(partial: Partial<Settings> = {}): Settings {
  return {
    id: 'acc',
    operatorId: 'op',
    workspaceId: 'ws-a',
    sandbox: true,
    panelTitle: 'ComentaAI',
    accountName: 'Amanda',
    igUsername: 'amanda.demo',
    igUserId: 'ig-business',
    pageId: '',
    graphVersion: 'v23.0',
    loginHost: 'facebook',
    appId: '',
    appSecretEnc: null,
    verifyToken: 'verify',
    accessTokenEnc: null,
    baselineReached: 0,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...partial,
  };
}

function client(sent: string[] = []): IgMessagingClient {
  return {
    async sendPrivateReply() {
      return { messageId: 'dm-1' };
    },
    async sendTextMessage(_from, _to, text) {
      sent.push(typeof text === 'string' ? text : text.text || '');
      return { messageId: 'txt-1' };
    },
    async replyToComment() {
      return { id: 'reply-1' };
    },
    async followerStatus() {
      return 'yes';
    },
    async publishImage() {
      return { mediaId: 'media' };
    },
    async publishCarousel() {
      return { mediaId: 'carousel' };
    },
    async publishReel() {
      return { mediaId: 'reel' };
    },
    async publishStory() {
      return { mediaId: 'story' };
    },
  };
}

describe('instagram inbox', () => {
  it('opens a conversation on the right person and keeps workspaces apart', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      db.settings.push(
        settings({
          id: 'acc-b',
          operatorId: 'op-b',
          workspaceId: 'ws-b',
          igUserId: 'ig-b',
        })
      );
      db.workspaces.push(
        {
          id: 'ws-a',
          name: 'A',
          status: 'active',
          ownerId: 'op',
          createdAt: NOW.toISOString(),
          updatedAt: NOW.toISOString(),
        },
        {
          id: 'ws-b',
          name: 'B',
          status: 'active',
          ownerId: 'op-b',
          createdAt: NOW.toISOString(),
          updatedAt: NOW.toISOString(),
        }
      );
    });

    await processDirectReply(store, {
      operatorId: 'op',
      accountId: 'acc',
      senderId: 'user-1',
      text: 'Oi, chegou o material?',
      mid: 'mid-1',
      now: NOW,
      origin: 'https://painel.test',
      client: client(),
      sandbox: true,
    });

    const inbox = store.read((db) => conversationsInWorkspace(db, 'ws-a'));
    expect(inbox).toHaveLength(1);
    expect(inbox[0]?.preview).toContain('material');
    const person = store.read((db) =>
      db.contacts.find((item) => item.id === inbox[0]?.contactId)
    );
    expect(person?.igsid).toBe('user-1');
    expect(store.read((db) => conversationsInWorkspace(db, 'ws-b'))).toHaveLength(
      0
    );
    const range = {
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T00:00:00.000Z',
    };
    const db = store.read((current) => current);
    expect(installationMetrics(db, range).openConversations).toBe(1);
    expect(
      workspaceRows(db, range).find((row) => row.id === 'ws-a')?.openConversations
    ).toBe(1);
  });

  it('lets the attendant reply, assign, note and label without leaving the inbox', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
    });
    await receiveDirectMessage(store, {
      accountId: 'acc',
      senderId: 'user-1',
      username: 'maria',
      text: 'Pode me mandar o link?',
      mid: 'mid-2',
      now: NOW,
    });
    const conversation = store.read((db) => db.conversations[0]!);
    const sent: string[] = [];
    await replyToConversation(store, {
      conversationId: conversation.id,
      operatorId: 'op',
      text: 'Segue o link',
      now: NOW,
      client: client(sent),
    });
    await store.transaction((db) => {
      assignConversation(db, conversation.id, 'op');
      addConversationNote(db, {
        conversationId: conversation.id,
        operatorId: 'op',
        body: 'Pediu o link de novo',
        now: NOW.toISOString(),
      });
      labelConversation(db, conversation.id, 'quente');
    });
    expect(sent).toEqual(['Segue o link']);
    const snapshot = store.read((db) => ({
      conversation: db.conversations[0]!,
      messages: db.messages.filter((item) => item.conversationId === conversation.id),
      notes: db.notes,
    }));
    expect(snapshot.messages.some((item) => item.direction === 'out')).toBe(true);
    expect(snapshot.conversation.assigneeId).toBe('op');
    expect(snapshot.conversation.labels).toContain('quente');
    expect(snapshot.notes).toHaveLength(1);
  });
});
