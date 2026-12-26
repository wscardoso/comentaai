import crypto from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createGraphClient } from './graph';
import { keywordMatches, selectAutomation } from './match';
import {
  processComment,
  processDirectReply,
  publishDuePosts,
  recordClick,
} from './pipeline';
import { emptyDatabase, IgStore } from './store';
import type {
  Automation,
  IgMessagingClient,
  InboundComment,
  OutboundMessage,
  Settings,
} from './types';
import { parseWebhook, verifyHubSignature } from './webhook';

const NOW = new Date('2026-12-15T15:00:00.000Z');

function settings(partial: Partial<Settings> = {}): Settings {
  return {
    id: 'acc',
    operatorId: 'op',
    workspaceId: 'ws-op',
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
    ...partial,
  };
}

function harness(
  rows: Automation[] = [automation()],
  extra?: Partial<Settings>
) {
  const store = new IgStore(emptyDatabase());
  store.read((db) => {
    db.settings.push(settings(extra));
    db.automations.push(...rows);
  });
  const asText = (message: string | OutboundMessage) =>
    typeof message === 'string' ? message : message.text || JSON.stringify(message);
  const calls = { dm: [] as string[], reply: 0, text: [] as string[] };
  const client: IgMessagingClient = {
    async sendPrivateReply(_ig, _commentId, message) {
      calls.dm.push(asText(message));
      return { messageId: `dm-${calls.dm.length}` };
    },
    async sendTextMessage(_ig, _to, message) {
      calls.text.push(asText(message));
      return { messageId: `txt-${calls.text.length}` };
    },
    async replyToComment() {
      calls.reply += 1;
      return { id: 'reply-1' };
    },
    async followerStatus() {
      return 'unknown';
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
  return { store, calls, client };
}

describe('keyword match', () => {
  it('matches a keyword inside the comment, ignoring case and accents', () => {
    expect(keywordMatches('eu QUERO o guia!', 'quero', 'contains')).toBe(true);
    expect(keywordMatches('Não tenho', 'nao', 'contains')).toBe(true);
    expect(keywordMatches('noite', 'oi', 'contains')).toBe(false);
    expect(keywordMatches('quero', 'quero o link', 'exact')).toBe(false);
    expect(keywordMatches('  Quero  ', 'quero', 'exact')).toBe(true);
    expect(
      keywordMatches('manda o BLACK hoje', 'quero, black', 'contains')
    ).toBe(true);
  });

  it('ignores a disabled automation and prefers the longest keyword', () => {
    const chosen = selectAutomation(
      [
        automation({ id: 'short', keyword: 'quero' }),
        automation({ id: 'off', keyword: 'quero o guia', enabled: false }),
        automation({
          id: 'long',
          keyword: 'quero o guia',
          updatedAt: '2026-12-14T00:00:00.000Z',
        }),
      ],
      comment({ text: 'eu quero o guia agora' })
    );
    expect(chosen?.id).toBe('long');
  });

  it('keeps a one-post automation off other posts', () => {
    const chosen = selectAutomation(
      [automation({ scope: 'one_post', postId: 'post-a' })],
      comment({ mediaId: 'post-b', text: 'QUERO' })
    );
    expect(chosen).toBeNull();
  });
});

describe('comment pipeline', () => {
  it('sends one private reply and one public reply', async () => {
    const { store, calls, client } = harness();
    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment(),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    expect(result.duplicate).toBe(false);
    expect(result.event?.outcome).toBe('sent');
    expect(calls.dm).toHaveLength(1);
    expect(calls.dm[0]).toContain('https://painel.test/api/ig/c/');
    expect(calls.reply).toBe(1);
    const saved = store.read((db) => db.automations[0]);
    expect(saved?.disparos).toBe(1);
    expect(saved?.dmsSent).toBe(1);
  });

  it('does not send twice for the same comment', async () => {
    const { store, calls, client } = harness();
    const input = {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment(),
      source: 'comments' as const,
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    };
    await processComment(store, input);
    const second = await processComment(store, input);
    expect(second.duplicate).toBe(true);
    expect(calls.dm).toHaveLength(1);
    expect(calls.reply).toBe(1);
    expect(store.read((db) => db.automations[0]?.dmsSent)).toBe(1);
    expect(store.read((db) => db.events)).toHaveLength(1);
  });

  it('does not DM someone who does not follow when the automation is follower-only', async () => {
    const { store, calls, client } = harness([
      automation({ followerOnly: true }),
    ]);
    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment({ isFollower: false }),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    expect(result.event?.outcome).toBe('skipped');
    expect(result.event?.reason).toBe('nao_segue');
    expect(calls.dm).toHaveLength(0);
    expect(calls.reply).toBe(0);
    expect(store.read((db) => db.automations[0]?.disparos)).toBe(0);
  });

  it('asks for follow confirmation when the API cannot tell yet', async () => {
    const { store, calls, client } = harness([
      automation({ followerOnly: true }),
    ]);
    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment({ isFollower: null }),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    expect(result.event?.outcome).toBe('gate');
    expect(calls.dm[0]).toContain('SEGUINDO');
    expect(calls.dm[0]).not.toContain('/api/ig/c/');
    expect(calls.reply).toBe(1);

    const followUp = await processDirectReply(store, {
      operatorId: 'op',
      accountId: 'acc',
      senderId: 'user-1',
      text: 'SEGUINDO',
      mid: 'mid-1',
      now: NOW,
      origin: 'https://painel.test',
      client,
      sandbox: true,
    });
    expect(followUp.handled).toBe(true);
    expect(calls.text[0]).toContain('/api/ig/c/');
    const again = await processDirectReply(store, {
      operatorId: 'op',
      accountId: 'acc',
      senderId: 'user-1',
      text: 'SEGUINDO',
      mid: 'mid-1',
      now: NOW,
      origin: 'https://painel.test',
      client,
      sandbox: true,
    });
    expect(again.duplicate).toBe(true);
    expect(calls.text).toHaveLength(1);
  });

  it('does nothing when the only matching automation is off', async () => {
    const { store, calls, client } = harness([automation({ enabled: false })]);
    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment(),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    expect(result.event?.reason).toBe('sem_automacao');
    expect(calls.dm).toHaveLength(0);
    expect(store.read((db) => db.automations[0]?.dmsSent)).toBe(0);
  });

  it('skips a comment older than 7 days', async () => {
    const { store, calls, client } = harness();
    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment({
        commentedAt: '2026-12-01T15:00:00.000Z',
      }),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    expect(result.event?.reason).toBe('janela_7_dias');
    expect(calls.dm).toHaveLength(0);
  });
});

describe('click tracking', () => {
  it('counts every click and ignores an unknown code', async () => {
    const { store, client } = harness();
    const result = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: comment(),
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    const tracking = result.event?.trackingCode;
    expect(tracking).toBeTruthy();
    const first = await recordClick(store, tracking!);
    const second = await recordClick(store, tracking!);
    expect(first?.destination).toBe('https://exemplo.com/guia');
    expect(second?.destination).toBe('https://exemplo.com/guia');
    expect(store.read((db) => db.automations[0]?.clicks)).toBe(2);
    expect(await recordClick(store, 'nao-existe')).toBeNull();
  });
});

describe('webhook', () => {
  it('verifies the Meta signature and parses a comment plus a message', () => {
    const raw = JSON.stringify({ ok: true });
    const sig =
      'sha256=' +
      crypto.createHmac('sha256', 'secret').update(raw).digest('hex');
    expect(verifyHubSignature('secret', raw, sig)).toBe(true);
    expect(verifyHubSignature('secret', raw, 'sha256=00')).toBe(false);
    expect(verifyHubSignature('', raw, sig)).toBe(false);

    const items = parseWebhook({
      object: 'instagram',
      entry: [
        {
          id: '17841400000000000',
          changes: [
            {
              field: 'comments',
              value: {
                id: 'comment-9',
                text: 'QUERO',
                from: { id: 'user-9', username: 'joao' },
                media: { id: 'media-9', media_product_type: 'FEED' },
              },
            },
          ],
          messaging: [
            {
              sender: { id: 'user-9' },
              message: { mid: 'm-9', text: 'SEGUINDO', is_echo: false },
            },
            {
              sender: { id: 'ig-business' },
              message: { mid: 'm-echo', text: 'oi', is_echo: true },
            },
          ],
        },
      ],
    });
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ type: 'message', mid: 'm-9' });
    expect(items[1]).toMatchObject({
      type: 'comment',
      comment: { commentId: 'comment-9', text: 'QUERO' },
    });
  });
});

describe('publish formats', () => {
  it('publishes image, carousel, reel and story via the client', async () => {
    const store = new IgStore(emptyDatabase());
    const kinds: string[] = [];
    store.read((db) => {
      db.settings.push(settings({ sandbox: false }));
      const rows: {
        id: string;
        mediaKind: 'image' | 'carousel' | 'reel' | 'story';
        imageUrl?: string;
        imageUrls?: string[];
        videoUrl?: string;
      }[] = [
        { id: 'p1', mediaKind: 'image', imageUrl: 'https://exemplo.com/a.jpg' },
        {
          id: 'p2',
          mediaKind: 'carousel',
          imageUrl: 'https://exemplo.com/a.jpg',
          imageUrls: [
            'https://exemplo.com/a.jpg',
            'https://exemplo.com/b.jpg',
          ],
        },
        { id: 'p3', mediaKind: 'reel', videoUrl: 'https://exemplo.com/v.mp4' },
        { id: 'p4', mediaKind: 'story', imageUrl: 'https://exemplo.com/s.jpg' },
      ];
      for (const row of rows) {
        db.posts.push({
          id: row.id,
          operatorId: 'op',
          accountId: 'acc',
          caption: row.id,
          imageUrl: row.imageUrl ?? '',
          imageUrls: row.imageUrls ?? [],
          videoUrl: row.videoUrl ?? '',
          mediaKind: row.mediaKind,
          scheduledAt: '2026-12-15T14:00:00.000Z',
          status: 'scheduled',
          error: null,
          publishedAt: null,
          mediaId: null,
        });
      }
    });
    const client: IgMessagingClient = {
      async sendPrivateReply() {
        return { messageId: 'x' };
      },
      async sendTextMessage() {
        return { messageId: 'x' };
      },
      async replyToComment() {
        return { id: 'x' };
      },
      async followerStatus() {
        return 'yes';
      },
      async publishImage() {
        kinds.push('image');
        return { mediaId: 'i' };
      },
      async publishCarousel() {
        kinds.push('carousel');
        return { mediaId: 'c' };
      },
      async publishReel() {
        kinds.push('reel');
        return { mediaId: 'r' };
      },
      async publishStory() {
        kinds.push('story');
        return { mediaId: 's' };
      },
    };
    const result = await publishDuePosts(
      store,
      'op',
      client,
      true,
      NOW,
      'acc'
    );
    expect(result).toEqual({ published: 4, failed: 0 });
    expect(kinds).toEqual(['image', 'carousel', 'reel', 'story']);
  });
});

describe('graph client', () => {
  it('posts a private reply to the official messages edge', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const client = createGraphClient({
      loginHost: 'facebook',
      graphVersion: 'v23.0',
      accessToken: 'token',
      pageId: 'page-1',
      igUserId: 'ig-1',
      fetchImpl: async (input, init) => {
        calls.push({
          url: String(input),
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        return new Response(JSON.stringify({ message_id: 'mid', id: '1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });
    await client.sendPrivateReply('ig-1', 'comment-1', 'oi');
    expect(calls[0]?.url).toBe(
      'https://graph.facebook.com/v23.0/page-1/messages'
    );
    expect(calls[0]?.body).toEqual({
      recipient: { comment_id: 'comment-1' },
      message: { text: 'oi' },
    });
  });
});
