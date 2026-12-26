import { describe, expect, it } from 'vitest';

import { contactsInWorkspace, timelineOf } from './contact';
import { processComment, recordClick } from './pipeline';
import { emptyDatabase, IgStore } from './store';
import type {
  Automation,
  IgMessagingClient,
  InboundComment,
  Settings,
} from './types';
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

function automation(): Automation {
  return {
    id: 'auto-1',
    operatorId: 'op',
    accountId: 'acc',
    name: 'Guia',
    keyword: 'QUERO',
    matchMode: 'contains',
    publicReplyTemplate: 'Olha o direct, @{usuario}',
    dmTemplate: 'Seu link: {link}',
    linkUrl: 'https://exemplo.com/guia',
    scope: 'all_posts',
    postId: null,
    followerOnly: false,
    kind: 'post',
    accent: 'default',
    dmFormat: 'text',
    buttonTitle: 'Abrir link',
    cardTitle: 'Seu material',
    cardImageUrl: '',
    enabled: true,
    thumbnailHue: 20,
    disparos: 0,
    dmsSent: 0,
    clicks: 0,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  };
}

function comment(partial: Partial<InboundComment> = {}): InboundComment {
  return {
    commentId: 'c-1',
    text: 'eu QUERO o guia',
    mediaId: 'media-1',
    mediaProductType: 'FEED',
    commenterId: 'user-1',
    username: 'maria',
    commentedAt: NOW.toISOString(),
    isFollower: true,
    ...partial,
  };
}

function client(): IgMessagingClient {
  return {
    async sendPrivateReply() {
      return { messageId: 'dm-1' };
    },
    async sendTextMessage() {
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

describe('workspace contacts', () => {
  it('creates one person from a comment and keeps the same history event', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      db.automations.push(automation());
    });

    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment(),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client: client(),
      hasCredentials: true,
    });

    const snapshot = store.read((db) => ({
      contacts: contactsInWorkspace(db, 'ws-a'),
      events: db.events,
    }));
    expect(snapshot.contacts).toHaveLength(1);
    expect(snapshot.contacts[0]?.username).toBe('maria');
    expect(snapshot.contacts[0]?.igsid).toBe('user-1');
    const timeline = store.read((db) =>
      timelineOf(db, snapshot.contacts[0]!.id)
    );
    expect(timeline.some((item) => item.eventId === result.event?.id)).toBe(
      true
    );
    expect(timeline[0]?.kind).toBe('comment');
  });

  it('does not duplicate the person when the same commenter writes again', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      db.automations.push(automation());
    });
    const base = {
      operatorId: 'op',
      accountId: 'acc',
      source: 'comments' as const,
      now: NOW,
      origin: 'https://painel.test',
      client: client(),
      hasCredentials: true,
    };
    await processComment(store, { ...base, comment: comment() });
    await processComment(store, {
      ...base,
      comment: comment({ commentId: 'c-2', text: 'quero de novo' }),
    });
    expect(store.read((db) => db.contacts)).toHaveLength(1);
    expect(store.read((db) => db.contactEvents).length).toBeGreaterThan(1);
  });

  it('records the click on the same person and keeps workspaces apart', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      db.settings.push(
        settings({
          id: 'acc-b',
          operatorId: 'op-b',
          workspaceId: 'ws-b',
          igUsername: 'outra.demo',
          igUserId: 'ig-b',
        })
      );
      db.automations.push(automation());
    });
    const sent = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment(),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client: client(),
      hasCredentials: true,
    });
    const code = sent.event?.trackingCode;
    expect(code).toBeTruthy();
    await recordClick(store, code!, NOW);

    const person = store.read((db) => db.contacts[0]!);
    const timeline = store.read((db) => timelineOf(db, person.id));
    expect(timeline.some((item) => item.kind === 'click')).toBe(true);
    expect(store.read((db) => contactsInWorkspace(db, 'ws-b'))).toHaveLength(0);

    const range = {
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T00:00:00.000Z',
    };
    const db = store.read((current) => current);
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
    expect(installationMetrics(db, range).people).toBe(1);
    expect(workspaceRows(db, range).find((row) => row.id === 'ws-a')?.people).toBe(
      1
    );
  });
});
