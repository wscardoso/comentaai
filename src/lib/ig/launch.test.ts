import { describe, expect, it } from 'vitest';

import { processComment, recordClick } from './pipeline';
import { emptyDatabase, IgStore } from './store';
import type {
  Automation,
  IgMessagingClient,
  InboundComment,
  Settings,
} from './types';
import { installationMetrics, workspaceRows } from './workspace';
import {
  addLaunchGroup,
  createLaunch,
  enterLaunch,
  launchesInWorkspace,
} from './launch';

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

function automation(partial: Partial<Automation> = {}): Automation {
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
    ...partial,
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

describe('manual launch queue', () => {
  it('sends the first three people to group 1 and the fourth to group 2', () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      db.workspaces.push({
        id: 'ws-a',
        name: 'A',
        status: 'active',
        ownerId: 'op',
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      });
      const launch = createLaunch(db, {
        workspaceId: 'ws-a',
        accountId: 'acc',
        operatorId: 'op',
        name: 'Turma de janeiro',
        capacity: 3,
        margin: 0,
        now: NOW.toISOString(),
      });
      addLaunchGroup(db, {
        launchId: launch.id,
        name: 'Grupo 1',
        inviteUrl: 'https://chat.whatsapp.com/grupo-1',
        now: NOW.toISOString(),
      });
      addLaunchGroup(db, {
        launchId: launch.id,
        name: 'Grupo 2',
        inviteUrl: 'https://chat.whatsapp.com/grupo-2',
        now: NOW.toISOString(),
      });
    });

    const launch = store.read((db) => db.launches[0]!);
    const destinations = [1, 2, 3, 4].map((index) =>
      store.read((db) =>
        enterLaunch(db, {
          slug: launch.slug,
          now: new Date(NOW.getTime() + index * 1000).toISOString(),
          igsid: `user-${index}`,
        })
      )
    );

    expect(destinations.slice(0, 3).every((item) => item?.inviteUrl === 'https://chat.whatsapp.com/grupo-1')).toBe(true);
    expect(destinations[3]?.inviteUrl).toBe('https://chat.whatsapp.com/grupo-2');
    expect(store.read((db) => db.launchEntries)).toHaveLength(4);
    expect(
      store.read((db) => db.launchGroups.find((item) => item.name === 'Grupo 1')?.status)
    ).toBe('full');
  });

  it('holds the queue when there is no next group', () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      const launch = createLaunch(db, {
        workspaceId: 'ws-a',
        accountId: 'acc',
        operatorId: 'op',
        name: 'Fila curta',
        capacity: 1,
        margin: 0,
        now: NOW.toISOString(),
      });
      addLaunchGroup(db, {
        launchId: launch.id,
        name: 'Único',
        inviteUrl: 'https://chat.whatsapp.com/unico',
        now: NOW.toISOString(),
      });
    });
    const slug = store.read((db) => db.launches[0]!.slug);
    expect(
      store.read((db) => enterLaunch(db, { slug, now: NOW.toISOString(), igsid: 'a' }))
        ?.inviteUrl
    ).toBe('https://chat.whatsapp.com/unico');
    const held = store.read((db) =>
      enterLaunch(db, { slug, now: NOW.toISOString(), igsid: 'b' })
    );
    expect(held?.held).toBe(true);
    expect(held?.inviteUrl).toBeNull();
    expect(store.read((db) => db.launches[0]?.queueEmpty)).toBe(true);
  });

  it('keeps the old link when the automation has no launch', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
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
    const clicked = await recordClick(store, sent.event!.trackingCode!, NOW);
    expect(clicked?.destination).toBe('https://exemplo.com/guia');
  });

  it('delivers the stable launch link and isolates workspaces', async () => {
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
      const launch = createLaunch(db, {
        workspaceId: 'ws-a',
        accountId: 'acc',
        operatorId: 'op',
        name: 'Janeiro',
        capacity: 3,
        margin: 0,
        now: NOW.toISOString(),
      });
      db.automations.push(
        automation({
          destination: 'launch',
          launchId: launch.id,
          linkUrl: 'https://exemplo.com/guia',
        })
      );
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
    const slug = store.read((db) => db.launches[0]!.slug);
    expect(sent.event?.dmBody).toContain(`/g/${slug}`);
    const clicked = await recordClick(store, sent.event!.trackingCode!, NOW);
    expect(clicked?.destination).toMatch(new RegExp(`^/g/${slug}\\?c=`));

    const range = {
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T00:00:00.000Z',
    };
    const db = store.read((current) => current);
    expect(launchesInWorkspace(db, 'ws-b')).toHaveLength(0);
    expect(installationMetrics(db, range).activeLaunches).toBe(1);
    expect(
      workspaceRows(db, range).find((row) => row.id === 'ws-a')?.activeLaunches
    ).toBe(1);
    expect(
      workspaceRows(db, range).find((row) => row.id === 'ws-b')?.activeLaunches
    ).toBe(0);
  });
});
