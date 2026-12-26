import { describe, expect, it } from 'vitest';

import {
  accountHasData,
  blankAccount,
  importInstagramAccounts,
  moveInstagramAccount,
  removeInstagramAccount,
} from './accounts';
import { decryptSecret } from './secrets';
import { emptyDatabase } from './store';
import type { Database, Operator } from './types';

const NOW = '2026-12-26T18:00:00.000Z';

function fixture(): { db: Database; admin: Operator; member: Operator } {
  const db = emptyDatabase();
  const admin: Operator = {
    id: 'admin', name: 'Admin', email: 'a@example.com',
    passwordHash: 'x', role: 'admin', createdAt: NOW,
  };
  const member: Operator = {
    id: 'member', name: 'Member', email: 'm@example.com',
    passwordHash: 'x', role: 'member', createdAt: NOW,
  };
  db.operators.push(admin, member);
  for (const id of ['digitall', 'digiodonto']) {
    db.workspaces.push({
      id, name: id, status: 'active', ownerId: admin.id,
      createdAt: NOW, updatedAt: NOW,
    });
    db.settings.push(blankAccount(db, admin.id, id, NOW));
  }
  db.members.push({
    workspaceId: 'digitall', operatorId: member.id, role: 'manager', createdAt: NOW,
  });
  return { db, admin, member };
}

function option(id: string) {
  return {
    accessToken: `token-${id}`,
    igUserId: id,
    igUsername: `user${id}`,
    accountName: `Conta ${id}`,
    pageId: `page-${id}`,
  };
}

function importRows(
  db: Database,
  operator: Operator,
  rows: { id: string; workspaceId: string }[]
) {
  return importInstagramAccounts(db, {
    operator,
    options: rows.map((row) => ({
      connected: option(row.id),
      workspaceId: row.workspaceId,
    })),
    loginHost: 'facebook',
    appId: 'app',
    appSecret: 'secret',
    now: NOW,
  });
}

describe('multiple Instagram accounts', () => {
  it('imports accounts into selected workspaces and reuses empty accounts', () => {
    const { db, admin } = fixture();
    const first = db.settings[0]!.id;
    importRows(db, admin, [
      { id: '1', workspaceId: 'digitall' },
      { id: '2', workspaceId: 'digitall' },
      { id: '3', workspaceId: 'digiodonto' },
    ]);
    expect(db.settings.map((s) => [s.igUserId, s.workspaceId])).toEqual([
      ['1', 'digitall'], ['3', 'digiodonto'], ['2', 'digitall'],
    ]);
    expect(db.settings[0]!.id).toBe(first);
    expect(decryptSecret(db.settings[0]!.accessTokenEnc!)).toBe('token-1');
    expect(db.settings.every((s) => !s.sandbox)).toBe(true);
  });

  it('updates an existing account without duplicating or replacing another', () => {
    const { db, admin } = fixture();
    importRows(db, admin, [{ id: '1', workspaceId: 'digitall' }]);
    const id = db.settings.find((s) => s.igUserId === '1')!.id;
    importRows(db, admin, [
      { id: '2', workspaceId: 'digitall' },
      { id: '1', workspaceId: 'digitall' },
    ]);
    expect(db.settings.filter((s) => s.igUserId === '1')).toHaveLength(1);
    expect(db.settings.find((s) => s.igUserId === '1')!.id).toBe(id);
    expect(db.settings.filter((s) => !s.sandbox)).toHaveLength(2);
  });

  it('rejects the whole import when a destination is forbidden', () => {
    const { db, member } = fixture();
    const before = structuredClone(db);
    expect(() =>
      importRows(db, member, [
        { id: '1', workspaceId: 'digitall' },
        { id: '2', workspaceId: 'digiodonto' },
      ])
    ).toThrow();
    expect(db).toEqual(before);
  });

  it('prevents the same Instagram from being active in two workspaces', () => {
    const { db, admin } = fixture();
    importRows(db, admin, [{ id: '1', workspaceId: 'digitall' }]);
    expect(() =>
      importRows(db, admin, [{ id: '1', workspaceId: 'digiodonto' }])
    ).toThrow(/outro workspace/);
  });

  it('deletes an unused account and keeps a placeholder for the workspace', () => {
    const { db, admin } = fixture();
    importRows(db, admin, [{ id: '1', workspaceId: 'digitall' }]);
    const account = db.settings.find((s) => s.igUserId === '1')!;
    expect(removeInstagramAccount(db, admin, account.id, NOW)).toBe('deleted');
    const remaining = db.settings.filter((s) => s.workspaceId === 'digitall');
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.placeholder).toBe(true);
  });

  it('archives an account with history and stops pending activity', () => {
    const { db, admin } = fixture();
    importRows(db, admin, [{ id: '1', workspaceId: 'digitall' }]);
    const account = db.settings.find((s) => s.igUserId === '1')!;
    db.posts.push({
      id: 'post', operatorId: admin.id, accountId: account.id, caption: 'Post',
      imageUrl: '', imageUrls: [], videoUrl: '', mediaKind: 'image',
      scheduledAt: NOW, status: 'scheduled', error: null,
      publishedAt: null, mediaId: null,
    });
    expect(accountHasData(db, account.id)).toBe(true);
    expect(() =>
      moveInstagramAccount(db, admin, account.id, 'digiodonto', NOW)
    ).toThrow();
    expect(removeInstagramAccount(db, admin, account.id, NOW)).toBe('archived');
    expect(account.archivedAt).toBe(NOW);
    expect(account.accessTokenEnc).toBeNull();
    expect(db.posts[0]!.status).toBe('failed');

    importRows(db, admin, [{ id: '1', workspaceId: 'digitall' }]);
    expect(db.settings.find((s) => s.id === account.id)!.archivedAt).toBeFalsy();
  });

  it('moves an account without history to another workspace', () => {
    const { db, admin } = fixture();
    importRows(db, admin, [{ id: '1', workspaceId: 'digitall' }]);
    const account = db.settings.find((s) => s.igUserId === '1')!;
    moveInstagramAccount(db, admin, account.id, 'digiodonto', NOW);
    expect(account.workspaceId).toBe('digiodonto');
    expect(
      db.settings.filter((s) => s.workspaceId === 'digiodonto')
    ).toHaveLength(1);
  });
});
