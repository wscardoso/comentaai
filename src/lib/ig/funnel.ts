import type { Database } from './types';

type DateRange = {
  from: string;
  to: string;
};

export type Funnel = {
  comments: number;
  dms: number;
  replies: number;
  clicks: number;
  entries: number;
};

function inRange(iso: string, range?: DateRange): boolean {
  if (!range) return true;
  return iso >= range.from && iso <= range.to;
}

function accountIdsOf(
  db: Database,
  workspaceId: string,
  launchId?: string
): Set<string> {
  if (launchId) {
    const launch = (db.launches ?? []).find(
      (item) => item.id === launchId && item.workspaceId === workspaceId
    );
    return new Set(launch ? [launch.accountId] : []);
  }
  return new Set(
    db.settings
      .filter((item) => item.workspaceId === workspaceId)
      .map((item) => item.id)
  );
}

function groupEntriesOf(
  db: Database,
  workspaceId: string,
  launchIds: Set<string>,
  range?: DateRange
): number {
  const liveLaunches = new Set(
    (db.launches ?? [])
      .filter(
        (launch) =>
          launchIds.has(launch.id) &&
          launch.workspaceId === workspaceId &&
          (db.whatsappNumbers ?? []).some(
            (item) =>
              item.workspaceId === workspaceId &&
              item.accountId === launch.accountId &&
              item.status === 'connected'
          )
      )
      .map((launch) => launch.id)
  );
  const groupIds = new Set(
    (db.launchGroups ?? [])
      .filter((item) => liveLaunches.has(item.launchId))
      .map((item) => item.id)
  );
  const joins = (db.contactEvents ?? []).filter(
    (item) =>
      item.workspaceId === workspaceId &&
      item.kind === 'join' &&
      Boolean(item.eventId && groupIds.has(item.eventId)) &&
      inRange(item.createdAt, range)
  ).length;
  const manual = (db.launchEntries ?? []).filter(
    (item) =>
      launchIds.has(item.launchId) &&
      !liveLaunches.has(item.launchId) &&
      inRange(item.createdAt, range)
  ).length;
  return joins + manual;
}

export function funnelOf(
  db: Database,
  input: { workspaceId: string; launchId?: string; range?: DateRange }
): Funnel {
  const accounts = accountIdsOf(db, input.workspaceId, input.launchId);
  const launchIds = input.launchId
    ? new Set([input.launchId])
    : new Set(
        (db.launches ?? [])
          .filter((item) => item.workspaceId === input.workspaceId)
          .map((item) => item.id)
      );
  const comments = db.events.filter(
    (item) =>
      accounts.has(item.accountId) &&
      item.reason !== 'proprio_comentario' &&
      inRange(item.createdAt, input.range)
  );
  return {
    comments: comments.length,
    dms: comments.filter(
      (item) => item.outcome === 'sent' || item.outcome === 'gate'
    ).length,
    replies: (db.messages ?? []).filter(
      (item) =>
        item.workspaceId === input.workspaceId &&
        item.direction === 'in' &&
        inRange(item.createdAt, input.range)
    ).length,
    clicks: db.clicks.filter(
      (item) =>
        accounts.has(item.accountId) && inRange(item.createdAt, input.range)
    ).length,
    entries: groupEntriesOf(db, input.workspaceId, launchIds, input.range),
  };
}

export function installationFunnel(db: Database, range?: DateRange): Funnel {
  return db.workspaces.reduce<Funnel>(
    (total, workspace) => {
      const next = funnelOf(db, { workspaceId: workspace.id, range });
      return {
        comments: total.comments + next.comments,
        dms: total.dms + next.dms,
        replies: total.replies + next.replies,
        clicks: total.clicks + next.clicks,
        entries: total.entries + next.entries,
      };
    },
    { comments: 0, dms: 0, replies: 0, clicks: 0, entries: 0 }
  );
}
