import type {
  Database,
  GroupMediaKind,
  GroupPost,
  GroupSend,
  LaunchGroup,
} from './types';
import type { IgStore } from './store';

function id(): string {
  return crypto.randomUUID();
}

export type GroupSender = (
  group: LaunchGroup,
  post: GroupPost
) => Promise<void>;

export function scheduleGroupPost(
  db: Database,
  input: {
    workspaceId: string;
    launchId: string;
    operatorId: string;
    body: string;
    mediaKind: GroupMediaKind;
    mediaUrl: string;
    scheduledAt: string;
    now: string;
  }
): GroupPost | null {
  const launch = (db.launches ?? []).find(
    (item) => item.id === input.launchId && item.workspaceId === input.workspaceId
  );
  if (!launch) return null;
  db.groupPosts = db.groupPosts ?? [];
  const post: GroupPost = {
    id: id(),
    workspaceId: input.workspaceId,
    launchId: input.launchId,
    operatorId: input.operatorId,
    body: input.body,
    mediaKind: input.mediaKind,
    mediaUrl: input.mediaUrl,
    scheduledAt: input.scheduledAt,
    status: 'scheduled',
    createdAt: input.now,
    updatedAt: input.now,
  };
  db.groupPosts.push(post);
  return post;
}

export function dueGroupPosts(
  db: Database,
  now: Date,
  workspaceId?: string
): GroupPost[] {
  const iso = now.toISOString();
  return (db.groupPosts ?? []).filter(
    (item) =>
      item.status === 'scheduled' &&
      item.scheduledAt <= iso &&
      (!workspaceId || item.workspaceId === workspaceId)
  );
}

function targetGroups(db: Database, launchId: string): LaunchGroup[] {
  return (db.launchGroups ?? []).filter(
    (item) =>
      item.launchId === launchId &&
      (item.status === 'open' || item.status === 'full')
  );
}

async function defaultSender(): Promise<void> {
  return;
}

const NURTURE_QUEUE = '__comentaaiNurtureQueue';

export function publishDueGroupPosts(
  store: IgStore,
  now = new Date(),
  sender: GroupSender = defaultSender,
  workspaceId?: string
): Promise<{ sent: number; failed: number }> {
  const bag = globalThis as typeof globalThis & {
    [NURTURE_QUEUE]?: Promise<unknown>;
  };
  const previous = bag[NURTURE_QUEUE] ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => publishGroupPosts(store, now, sender, workspaceId));
  bag[NURTURE_QUEUE] = next.catch(() => undefined);
  return next;
}

async function publishGroupPosts(
  store: IgStore,
  now: Date,
  sender: GroupSender,
  workspaceId?: string
): Promise<{ sent: number; failed: number }> {
  const deliver = sender ?? defaultSender;
  const due = store.read((db) =>
    dueGroupPosts(db, now, workspaceId).map((item) => item.id)
  );
  let sent = 0;
  let failed = 0;
  for (const postId of due) {
    const snapshot = store.read((db) => {
      const post = db.groupPosts.find((item) => item.id === postId) ?? null;
      return {
        post,
        groups: post ? targetGroups(db, post.launchId) : [],
      };
    });
    if (!snapshot.post) continue;
    const results: GroupSend[] = [];
    for (const group of snapshot.groups) {
      try {
        await deliver(group, snapshot.post);
        results.push({
          id: id(),
          postId: snapshot.post.id,
          groupId: group.id,
          launchId: snapshot.post.launchId,
          workspaceId: snapshot.post.workspaceId,
          status: 'sent',
          error: null,
          createdAt: now.toISOString(),
        });
        sent += 1;
      } catch (error) {
        results.push({
          id: id(),
          postId: snapshot.post.id,
          groupId: group.id,
          launchId: snapshot.post.launchId,
          workspaceId: snapshot.post.workspaceId,
          status: 'failed',
          error: error instanceof Error ? error.message : 'falha_envio',
          createdAt: now.toISOString(),
        });
        failed += 1;
      }
    }
    await store.transaction((db) => {
      const post = db.groupPosts.find((item) => item.id === postId);
      if (!post || post.status !== 'scheduled') return;
      db.groupSends = db.groupSends ?? [];
      db.groupSends.push(...results);
      post.status = results.some((item) => item.status === 'failed')
        ? 'failed'
        : 'published';
      post.updatedAt = now.toISOString();
    });
  }
  return { sent, failed };
}
