import type {
  Automation,
  Database,
  Launch,
  LaunchEntry,
  LaunchGroup,
} from './types';

function id(): string {
  return crypto.randomUUID();
}

export function slugify(value: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'lancamento';
}

function uniqueSlug(db: Database, base: string): string {
  let slug = base;
  let n = 2;
  while (db.launches.some((item) => item.slug === slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

export function launchesInWorkspace(
  db: Database,
  workspaceId: string
): Launch[] {
  return (db.launches ?? [])
    .filter((item) => item.workspaceId === workspaceId)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function groupsOf(db: Database, launchId: string): LaunchGroup[] {
  return (db.launchGroups ?? [])
    .filter((item) => item.launchId === launchId)
    .slice()
    .sort((a, b) => a.position - b.position);
}

export function createLaunch(
  db: Database,
  input: {
    workspaceId: string;
    accountId: string;
    operatorId: string;
    name: string;
    capacity: number;
    margin: number;
    now: string;
  }
): Launch {
  db.launches = db.launches ?? [];
  const launch: Launch = {
    id: id(),
    workspaceId: input.workspaceId,
    accountId: input.accountId,
    operatorId: input.operatorId,
    name: input.name,
    slug: uniqueSlug(db, slugify(input.name)),
    capacity: Math.max(1, Math.floor(input.capacity)),
    margin: Math.max(0, Math.floor(input.margin)),
    status: 'active',
    queueEmpty: false,
    createdAt: input.now,
    updatedAt: input.now,
  };
  db.launches.push(launch);
  return launch;
}

export function addLaunchGroup(
  db: Database,
  input: {
    launchId: string;
    name: string;
    inviteUrl: string;
    capacity?: number;
    now: string;
  }
): LaunchGroup | null {
  const launch = db.launches.find((item) => item.id === input.launchId);
  if (!launch) return null;
  db.launchGroups = db.launchGroups ?? [];
  const position = groupsOf(db, launch.id).length;
  const group: LaunchGroup = {
    id: id(),
    launchId: launch.id,
    workspaceId: launch.workspaceId,
    name: input.name,
    inviteUrl: input.inviteUrl,
    capacity: input.capacity ?? launch.capacity,
    filled: 0,
    status: 'open',
    position,
    waJid: null,
    createdAt: input.now,
  };
  db.launchGroups.push(group);
  launch.queueEmpty = false;
  launch.updatedAt = input.now;
  return group;
}

function limitOf(launch: Launch, group: LaunchGroup): number {
  return Math.max(1, group.capacity - launch.margin);
}

function numberConnected(db: Database, launch: Launch): boolean {
  return (db.whatsappNumbers ?? []).some(
    (item) =>
      item.workspaceId === launch.workspaceId &&
      item.accountId === launch.accountId &&
      item.status === 'connected'
  );
}

function groupIsOpen(
  launch: Launch,
  group: LaunchGroup,
  live: boolean
): boolean {
  if (group.status !== 'open') return false;
  if (live) return true;
  return group.filled < limitOf(launch, group);
}

export function occupancyLimit(launch: Launch, group: LaunchGroup): number {
  return limitOf(launch, group);
}

export function launchPath(launch: Launch): string {
  return `/g/${launch.slug}`;
}

export function launchAbsoluteUrl(origin: string, launch: Launch): string {
  return `${origin.replace(/\/$/, '')}${launchPath(launch)}`;
}

function whatsappDestination(
  db: Database,
  automation: Automation
): string | null {
  if (automation.destination !== 'whatsapp') return null;
  const account = db.settings.find((item) => item.id === automation.accountId);
  const number = (db.whatsappNumbers ?? []).find(
    (item) =>
      item.accountId === automation.accountId &&
      item.workspaceId === account?.workspaceId
  );
  if (!number?.phone) return '';
  const digits = number.phone.replace(/\D/g, '');
  const text = (automation.whatsappMessage || '').trim();
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function destinationForAutomation(
  db: Database,
  automation: Automation,
  origin: string
): string {
  const whatsapp = whatsappDestination(db, automation);
  if (whatsapp !== null) return whatsapp;
  if (automation.destination === 'launch' && automation.launchId) {
    const launch = (db.launches ?? []).find(
      (item) =>
        item.id === automation.launchId &&
        item.accountId === automation.accountId
    );
    if (launch) return launchAbsoluteUrl(origin, launch);
  }
  return automation.linkUrl;
}

export function clickDestination(
  db: Database,
  automation: Automation,
  gateDestination?: string | null
): string {
  if (gateDestination) return gateDestination;
  const whatsapp = whatsappDestination(db, automation);
  if (whatsapp !== null) return whatsapp;
  if (automation.destination === 'launch' && automation.launchId) {
    const launch = (db.launches ?? []).find(
      (item) => item.id === automation.launchId
    );
    if (launch) return launchPath(launch);
  }
  return automation.linkUrl;
}

export type EnterResult = {
  launch: Launch;
  group: LaunchGroup | null;
  entry: LaunchEntry | null;
  inviteUrl: string | null;
  held: boolean;
};

export function enterLaunch(
  db: Database,
  input: {
    slug: string;
    now: string;
    igsid?: string | null;
    contactId?: string | null;
  }
): EnterResult | null {
  const launch = (db.launches ?? []).find((item) => item.slug === input.slug);
  if (!launch || launch.status !== 'active') return null;
  db.launchEntries = db.launchEntries ?? [];
  const groups = groupsOf(db, launch.id);
  const live = numberConnected(db, launch);
  const open = groups.find((group) => groupIsOpen(launch, group, live));
  if (!open) {
    launch.queueEmpty = true;
    launch.updatedAt = input.now;
    return {
      launch,
      group: null,
      entry: null,
      inviteUrl: null,
      held: true,
    };
  }
  const entry: LaunchEntry = {
    id: id(),
    launchId: launch.id,
    groupId: open.id,
    workspaceId: launch.workspaceId,
    contactId: input.contactId ?? null,
    igsid: input.igsid ?? null,
    createdAt: input.now,
  };
  db.launchEntries.push(entry);
  if (!live) {
    open.filled += 1;
    if (open.filled >= limitOf(launch, open)) {
      open.status = 'full';
    }
  }
  const nextOpen = groupsOf(db, launch.id).some((group) =>
    groupIsOpen(launch, group, live)
  );
  launch.queueEmpty =
    !nextOpen && (live ? open.status !== 'open' : open.status === 'full');
  launch.updatedAt = input.now;
  return {
    launch,
    group: open,
    entry,
    inviteUrl: open.inviteUrl,
    held: false,
  };
}
