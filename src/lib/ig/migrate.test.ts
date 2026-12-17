import { describe, expect, it } from 'vitest';

import { migrateDatabase } from './migrate';

describe('database migration', () => {
  it('fills account ids and makes the first operator an admin', () => {
    const db = migrateDatabase({
      version: 1,
      platformName: 'Marca',
      operators: [
        {
          id: 'op1',
          name: 'A',
          email: 'a@example.com',
          passwordHash: 'x',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'op2',
          name: 'B',
          email: 'b@example.com',
          passwordHash: 'y',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      settings: [
        {
          operatorId: 'op1',
          panelTitle: 'Marca',
          sandbox: true,
          accountName: 'A',
          igUsername: 'a',
          igUserId: '1',
          pageId: '',
          graphVersion: 'v23.0',
          loginHost: 'facebook',
          appId: '',
          appSecretEnc: null,
          verifyToken: 'verify-token',
          accessTokenEnc: null,
          baselineReached: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      automations: [
        {
          id: 'auto',
          operatorId: 'op1',
          name: 'Guia',
          keyword: 'QUERO',
          matchMode: 'contains',
          publicReplyTemplate: 'oi',
          dmTemplate: '{link}',
          linkUrl: 'https://exemplo.com',
          scope: 'all_posts',
          postId: null,
          followerOnly: false,
          kind: 'post',
          accent: 'default',
          enabled: true,
          thumbnailHue: 1,
          disparos: 0,
          dmsSent: 0,
          clicks: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(db.operators[0]?.role).toBe('admin');
    expect(db.operators[1]?.role).toBe('member');
    expect(db.settings[0]?.id).toBe('op1');
    expect(db.automations[0]?.accountId).toBe('op1');
    expect(db.invites).toEqual([]);
    expect(db.passwordResets).toEqual([]);
  });
});
