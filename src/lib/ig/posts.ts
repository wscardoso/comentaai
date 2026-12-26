import crypto from 'node:crypto';

import type { Database, ScheduledPost } from './types';

export function schedulePosts(
  db: Database,
  input: {
    workspaceId: string;
    operatorId: string;
    accountIds: string[];
    content: Pick<
      ScheduledPost,
      'caption' | 'imageUrl' | 'imageUrls' | 'videoUrl' | 'mediaKind' | 'scheduledAt'
    >;
  }
): ScheduledPost[] {
  const ids = [...new Set(input.accountIds)];
  if (!ids.length) throw new Error('Selecione pelo menos uma conta');
  for (const id of ids) {
    const account = db.settings.find(
      (item) =>
        item.id === id &&
        item.workspaceId === input.workspaceId &&
        !item.archivedAt
    );
    if (!account) throw new Error('Conta não encontrada neste workspace');
  }
  const posts: ScheduledPost[] = ids.map((accountId) => ({
    ...input.content,
    imageUrls: [...input.content.imageUrls],
    id: crypto.randomUUID(),
    operatorId: input.operatorId,
    accountId,
    status: 'scheduled',
    error: null,
    publishedAt: null,
    mediaId: null,
  }));
  db.posts.push(...posts);
  return posts;
}

export function retryFailedPosts(
  db: Database,
  workspaceId: string,
  now: string
): string[] {
  const accounts = new Set(
    db.settings
      .filter((item) => item.workspaceId === workspaceId && !item.archivedAt)
      .map((item) => item.id)
  );
  const retried: string[] = [];
  for (const post of db.posts) {
    if (!accounts.has(post.accountId) || post.status !== 'failed') continue;
    post.status = 'scheduled';
    post.scheduledAt = now;
    post.error = null;
    retried.push(post.id);
  }
  return retried;
}
