import { describe, expect, it } from 'vitest';

import { processComment, processDirectReply } from './pipeline';
import { emptyDatabase, IgStore } from './store';
import type { Automation, IgMessagingClient, Settings } from './types';

const NOW = new Date('2026-12-15T15:00:00.000Z');

describe('agent conversation', () => {
  it('asks questions one by one before sending the link', async () => {
    const store = new IgStore(emptyDatabase());
    const settings: Settings = {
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
    };
    const automation: Automation = {
      id: 'auto-agent',
      operatorId: 'op',
      accountId: 'acc',
      name: 'Agente',
      keyword: 'INFO',
      matchMode: 'contains',
      publicReplyTemplate: 'Te chamei no direct, @{usuario}.',
      dmTemplate: 'Obrigado! Link: {link}',
      linkUrl: 'https://exemplo.com/q',
      scope: 'all_posts',
      postId: null,
      followerOnly: false,
      kind: 'agent',
      accent: 'default',
      dmFormat: 'button',
      buttonTitle: 'Abrir',
      cardTitle: 'Material',
      cardImageUrl: '',
      enabled: true,
      thumbnailHue: 1,
      disparos: 0,
      dmsSent: 0,
      clicks: 0,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    };
    store.read((db) => {
      db.settings.push(settings);
      db.automations.push(automation);
      db.questions.push(
        {
          id: 'q1',
          operatorId: 'op',
          accountId: 'acc',
          prompt: 'Qual seu objetivo?',
          enabled: true,
          position: 0,
        },
        {
          id: 'q2',
          operatorId: 'op',
          accountId: 'acc',
          prompt: 'PDF ou vídeo?',
          enabled: true,
          position: 1,
        }
      );
    });

    const texts: string[] = [];
    const client: IgMessagingClient = {
      async sendPrivateReply(_a, _b, message) {
        texts.push(typeof message === 'string' ? message : message.text || '');
        return { messageId: 'dm1' };
      },
      async sendTextMessage(_a, _b, message) {
        if (typeof message === 'string') texts.push(message);
        else if (message.text) texts.push(message.text);
        else texts.push(JSON.stringify(message));
        return { messageId: 'txt' };
      },
      async replyToComment() {
        return { id: 'r1' };
      },
      async followerStatus() {
        return 'yes';
      },
      async publishImage() {
        return { mediaId: 'm' };
      },
      async publishCarousel() {
        return { mediaId: 'c' };
      },
      async publishReel() {
        return { mediaId: 'reel' };
      },
      async publishStory() {
        return { mediaId: 'story' };
      },
    };

    const first = await processComment(store, {
      operatorId: 'op',
      accountId: 'acc',
      comment: {
        commentId: 'c1',
        text: 'quero INFO',
        mediaId: null,
        mediaProductType: 'FEED',
        commenterId: 'user-1',
        username: 'maria',
        commentedAt: NOW.toISOString(),
      },
      source: 'comments',
      now: NOW,
      origin: 'https://painel.test',
      client,
      hasCredentials: true,
    });
    expect(first.event?.reason).toBe('aguardando_perguntas');
    expect(texts[0]).toContain('Qual seu objetivo?');

    await processDirectReply(store, {
      operatorId: 'op',
      accountId: 'acc',
      senderId: 'user-1',
      text: 'Emagrecer',
      mid: 'mid-1',
      now: NOW,
      origin: 'https://painel.test',
      client,
      sandbox: true,
    });
    expect(texts.at(-1)).toContain('PDF ou vídeo?');

    await processDirectReply(store, {
      operatorId: 'op',
      accountId: 'acc',
      senderId: 'user-1',
      text: 'PDF',
      mid: 'mid-2',
      now: NOW,
      origin: 'https://painel.test',
      client,
      sandbox: true,
    });
    const thread = store.read((db) => db.agentThreads[0]);
    expect(thread?.linkSent).toBe(true);
    expect(thread?.answers).toHaveLength(2);
    expect(texts.at(-1)).toContain('template_type');
  });
});
