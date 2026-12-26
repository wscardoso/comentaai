import { describe, expect, it } from 'vitest';

import { addLaunchGroup, createLaunch } from './launch';
import {
  dueGroupPosts,
  publishDueGroupPosts,
  scheduleGroupPost,
} from './nurture';
import { emptyDatabase, IgStore } from './store';
import type { Settings } from './types';
import { cronAuthorized } from './cron';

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

describe('group nurture', () => {
  it('sends overdue content to open groups and records the result', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      const launch = createLaunch(db, {
        workspaceId: 'ws-a',
        accountId: 'acc',
        operatorId: 'op',
        name: 'Janeiro',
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
      scheduleGroupPost(db, {
        workspaceId: 'ws-a',
        launchId: launch.id,
        operatorId: 'op',
        body: 'Aula ao vivo às 20h',
        mediaKind: 'text',
        mediaUrl: '',
        scheduledAt: '2026-12-15T14:00:00.000Z',
        now: NOW.toISOString(),
      });
    });

    expect(store.read((db) => dueGroupPosts(db, NOW))).toHaveLength(1);
    const result = await publishDueGroupPosts(store, NOW);
    expect(result.sent).toBe(2);
    expect(result.failed).toBe(0);
    const history = store.read((db) => db.groupSends);
    expect(history).toHaveLength(2);
    expect(history.every((item) => item.status === 'sent')).toBe(true);
    expect(store.read((db) => db.groupPosts[0]?.status)).toBe('published');
  });

  it('records an error when the sender fails and keeps Instagram posts apart', async () => {
    const store = new IgStore(emptyDatabase());
    store.read((db) => {
      db.settings.push(settings());
      const launch = createLaunch(db, {
        workspaceId: 'ws-a',
        accountId: 'acc',
        operatorId: 'op',
        name: 'Janeiro',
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
      scheduleGroupPost(db, {
        workspaceId: 'ws-a',
        launchId: launch.id,
        operatorId: 'op',
        body: 'Falha proposital',
        mediaKind: 'text',
        mediaUrl: '',
        scheduledAt: '2026-12-15T14:00:00.000Z',
        now: NOW.toISOString(),
      });
    });
    const result = await publishDueGroupPosts(store, NOW, async () => {
      throw new Error('sessao_whatsapp');
    });
    expect(result.failed).toBe(1);
    expect(store.read((db) => db.groupSends[0]?.status)).toBe('failed');
    expect(store.read((db) => db.groupSends[0]?.error)).toBe('sessao_whatsapp');
    expect(store.read((db) => db.posts)).toHaveLength(0);
  });

  it('does not authorize the group cron without the secret', () => {
    expect(cronAuthorized(null, 'cron-secret-with-16')).toBe(false);
    expect(cronAuthorized('Bearer short', 'short')).toBe(false);
  });
});
