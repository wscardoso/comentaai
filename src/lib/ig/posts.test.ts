import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { blankAccount } from './accounts';
import { mediaPath, saveMedia } from './media';
import { retryFailedPosts, schedulePosts } from './posts';
import { emptyDatabase } from './store';

const NOW = '2026-12-26T18:00:00.000Z';
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const db = emptyDatabase();
  for (const [id, workspaceId] of [
    ['a', 'w1'],
    ['b', 'w1'],
    ['c', 'w2'],
    ['d', 'w1'],
  ]) {
    db.settings.push({
      ...blankAccount(db, 'op', workspaceId!, NOW),
      id: id!,
      placeholder: false,
      archivedAt: id === 'd' ? NOW : null,
    });
  }
  return db;
}

const content = {
  caption: 'Conteúdo',
  imageUrl: 'https://example.com/a.jpg',
  imageUrls: ['https://example.com/a.jpg'],
  videoUrl: '',
  mediaKind: 'image' as const,
  scheduledAt: NOW,
};

describe('scheduling for multiple accounts', () => {
  it('creates one post per selected account', () => {
    const db = fixture();
    const posts = schedulePosts(db, {
      workspaceId: 'w1',
      operatorId: 'op',
      accountIds: ['a', 'b', 'a'],
      content,
    });
    expect(posts.map((post) => post.accountId)).toEqual(['a', 'b']);
    expect(new Set(posts.map((post) => post.id)).size).toBe(2);
  });

  it.each([[[]], [['a', 'c']], [['a', 'd']], [['missing']]])(
    'rejects invalid selection %j without creating posts',
    (accountIds) => {
      const db = fixture();
      expect(() =>
        schedulePosts(db, {
          workspaceId: 'w1',
          operatorId: 'op',
          accountIds,
          content,
        })
      ).toThrow();
      expect(db.posts).toHaveLength(0);
    }
  );

  it('retries only failed posts in the workspace', () => {
    const db = fixture();
    const [a, b] = schedulePosts(db, {
      workspaceId: 'w1',
      operatorId: 'op',
      accountIds: ['a', 'b'],
      content,
    });
    const [c] = schedulePosts(db, {
      workspaceId: 'w2',
      operatorId: 'op',
      accountIds: ['c'],
      content,
    });
    a!.status = 'failed';
    a!.error = 'erro';
    b!.status = 'published';
    c!.status = 'failed';
    expect(retryFailedPosts(db, 'w1', NOW)).toEqual([a!.id]);
    expect(a!.status).toBe('scheduled');
    expect(a!.error).toBeNull();
    expect(b!.status).toBe('published');
    expect(c!.status).toBe('failed');
  });
});

describe('media uploads', () => {
  function dir() {
    const value = fs.mkdtempSync(path.join(os.tmpdir(), 'comentaai-media-'));
    dirs.push(value);
    return value;
  }

  it('stores JPEG images under unpredictable names', async () => {
    const root = dir();
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const name = await saveMedia(new File([bytes], '../../foto.jpg', { type: 'image/jpeg' }), 'image', root);
    expect(name).toMatch(/^[a-f0-9]{64}\.jpg$/);
    expect(fs.readFileSync(mediaPath(name, root)!)).toEqual(bytes);
    expect(mediaPath('../db.json', root)).toBeNull();
  });

  it('rejects files whose content does not match the expected media', async () => {
    const root = dir();
    await expect(
      saveMedia(new File(['<svg></svg>'], 'x.jpg', { type: 'image/jpeg' }), 'image', root)
    ).rejects.toThrow();
    const video = Buffer.concat([Buffer.from([0, 0, 0, 20]), Buffer.from('ftypisom0000')]);
    await expect(
      saveMedia(new File([video], 'x.mp4', { type: 'video/mp4' }), 'image', root)
    ).rejects.toThrow();
    expect(
      await saveMedia(new File([video], 'x.mp4', { type: 'video/mp4' }), 'video', root)
    ).toMatch(/\.mp4$/);
  });
});
