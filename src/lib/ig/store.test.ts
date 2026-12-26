import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { recordClick } from './pipeline';
import { openFileStore } from './store';
import type { Automation, CommentEvent, Settings } from './types';

const NOW = '2026-12-15T15:00:00.000Z';

describe('file store shared by two instances', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('creates the data directory before the first write', async () => {
    const dir = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'ig-store-')),
      'missing'
    );
    dirs.push(path.dirname(dir));
    const store = openFileStore(dir);
    await store.transaction((db) => {
      db.operators.push({
        id: 'op',
        name: 'Weyner',
        email: 'weyner@example.com',
        passwordHash: 'x',
        role: 'admin',
        createdAt: NOW,
      });
    });
    expect(fs.existsSync(path.join(dir, 'db.json'))).toBe(true);
    expect(store.read((db) => db.operators)).toHaveLength(1);
  });

  it('counts a click from an instance that was opened before the comment existed', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-store-'));
    dirs.push(dir);
    const stale = openFileStore(dir);
    const writer = openFileStore(dir);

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
      verifyToken: 'verify-token',
      accessTokenEnc: null,
      baselineReached: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const automation: Automation = {
      id: 'auto-1',
      operatorId: 'op',
      accountId: 'acc',
      name: 'Guia',
      keyword: 'QUERO',
      matchMode: 'contains',
      publicReplyTemplate: 'oi',
      dmTemplate: '{link}',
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
      thumbnailHue: 10,
      disparos: 1,
      dmsSent: 1,
      clicks: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const event: CommentEvent = {
      id: 'event-1',
      operatorId: 'op',
      accountId: 'acc',
      commentId: 'c-1',
      mediaId: null,
      commenterId: 'user-1',
      username: 'maria',
      text: 'quero',
      automationId: 'auto-1',
      outcome: 'sent',
      reason: null,
      dmBody: 'https://painel.test/api/ig/c/abc',
      dmFormat: 'text',
      publicReplyBody: 'oi',
      trackingCode: 'abc',
      messageId: 'm',
      publicReplyId: 'r',
      createdAt: NOW,
    };

    await writer.transaction((db) => {
      db.settings.push(settings);
      db.automations.push(automation);
      db.events.push(event);
    });

    const found = await recordClick(stale, 'abc', new Date(NOW));
    expect(found?.destination).toBe('https://exemplo.com/guia');
    expect(writer.read((db) => db.automations[0]?.clicks)).toBe(1);
    expect(stale.read((db) => db.settings)).toHaveLength(1);
    expect(stale.read((db) => db.clicks)).toHaveLength(1);
  });

  it('adopts the saved panel title as the installation name', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-store-'));
    dirs.push(dir);
    fs.writeFileSync(
      path.join(dir, 'db.json'),
      JSON.stringify({
        version: 1,
        settings: [{ panelTitle: 'Casa Nova' }],
      })
    );
    const store = openFileStore(dir);
    expect(store.read((db) => db.platformName)).toBe('Casa Nova');
  });
});
