import { describe, expect, it } from 'vitest';

import { timelineOf } from './contact';
import { funnelOf } from './funnel';
import { addLaunchGroup, createLaunch, enterLaunch } from './launch';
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

function settings(): Settings {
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

function comment(): InboundComment {
  return {
    commentId: 'c-1',
    text: 'eu QUERO o guia',
    mediaId: 'media-1',
    mediaProductType: 'FEED',
    commenterId: 'user-1',
    username: 'maria',
    commentedAt: NOW.toISOString(),
    isFollower: true,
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

describe('workspace funnel', () => {
  it('counts the same comment in history, contact timeline and funnel', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      db.automations.push(automation());
      db.workspaces.push({
        id: 'ws-a',
        name: 'A',
        status: 'active',
        ownerId: 'op',
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      });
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
    await recordClick(store, sent.event!.trackingCode!, NOW);
    store.read((db) => {
      const launch = createLaunch(db, {
        workspaceId: 'ws-a',
        accountId: 'acc',
        operatorId: 'op',
        name: 'Janeiro',
        capacity: 10,
        margin: 0,
        now: NOW.toISOString(),
      });
      addLaunchGroup(db, {
        launchId: launch.id,
        name: 'Grupo 1',
        inviteUrl: 'https://chat.whatsapp.com/g1',
        now: NOW.toISOString(),
      });
      enterLaunch(db, { slug: launch.slug, now: NOW.toISOString() });
    });

    const range = {
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T00:00:00.000Z',
    };
    const snapshot = store.read((db) => {
      const person = db.contacts[0]!;
      return {
        eventId: sent.event!.id,
        history: db.events.filter((item) => item.id === sent.event!.id),
        timeline: timelineOf(db, person.id),
        funnel: funnelOf(db, { workspaceId: 'ws-a', range }),
        launchFunnel: funnelOf(db, {
          workspaceId: 'ws-a',
          launchId: db.launches[0]!.id,
          range,
        }),
        metrics: installationMetrics(db, range),
        row: workspaceRows(db, range)[0]!,
      };
    });

    expect(snapshot.history).toHaveLength(1);
    expect(
      snapshot.timeline.some((item) => item.eventId === snapshot.eventId)
    ).toBe(true);
    expect(snapshot.funnel.comments).toBe(1);
    expect(snapshot.funnel.dms).toBe(1);
    expect(snapshot.funnel.clicks).toBe(1);
    expect(snapshot.funnel.entries).toBe(1);
    expect(snapshot.launchFunnel.entries).toBe(1);
    expect(snapshot.metrics.comments).toBe(1);
    expect(snapshot.metrics.dms).toBe(1);
    expect(snapshot.metrics.clicks).toBe(1);
    expect(snapshot.metrics.groupEntries).toBe(1);
    expect(snapshot.row.comments).toBe(1);
    expect(snapshot.row.clicks).toBe(1);
    expect(snapshot.row.groupEntries).toBe(1);
  });
});
