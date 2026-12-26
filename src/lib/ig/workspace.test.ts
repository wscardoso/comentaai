import { describe, expect, it } from 'vitest';

import { migrateDatabase } from './migrate';
import { readSession, signSession } from './secrets';
import { emptyDatabase } from './store';
import type { Database, Operator, Settings } from './types';
import {
  acceptWorkspaceInvite,
  accountsVisibleTo,
  canAccessWorkspace,
  canOpenOrchestration,
  createWorkspace,
  installationMetrics,
  joinWorkspace,
  provisionOperator,
  workspaceRows,
} from './workspace';

const NOW = '2026-12-15T15:00:00.000Z';

function operator(
  id: string,
  role: Operator['role'] = 'member'
): Operator {
  return {
    id,
    name: id,
    email: `${id}@example.com`,
    passwordHash: 'x',
    role,
    createdAt: NOW,
  };
}

function account(
  id: string,
  operatorId: string,
  partial: Partial<Settings> = {}
): Settings {
  return {
    id,
    operatorId,
    workspaceId: '',
    sandbox: true,
    panelTitle: 'ComentaAI',
    accountName: id,
    igUsername: id,
    igUserId: id,
    pageId: '',
    graphVersion: 'v23.0',
    loginHost: 'facebook',
    appId: '',
    appSecretEnc: null,
    verifyToken: 'verify',
    accessTokenEnc: null,
    baselineReached: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  };
}

function migratedPair(): Database {
  return migrateDatabase({
    version: 1,
    platformName: 'Marca',
    operators: [operator('op-a', 'admin'), operator('op-b')],
    settings: [
      account('acc-a', 'op-a', { accountName: 'Cliente A' }),
      account('acc-b', 'op-b', {
        accountName: 'Cliente B',
        sandbox: false,
        accessTokenEnc: 'enc',
      }),
    ],
    automations: [
      {
        id: 'auto-a',
        operatorId: 'op-a',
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
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  });
}

describe('workspace migration', () => {
  it('gives each old operator an owned workspace and attaches their Instagram accounts', () => {
    const db = migratedPair();

    expect(db.workspaces).toHaveLength(2);
    expect(db.members).toHaveLength(2);

    const workspaceA = db.workspaces.find((item) => item.ownerId === 'op-a');
    const workspaceB = db.workspaces.find((item) => item.ownerId === 'op-b');
    expect(workspaceA).toBeTruthy();
    expect(workspaceB).toBeTruthy();
    expect(db.members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          workspaceId: workspaceA!.id,
          operatorId: 'op-a',
          role: 'owner',
        }),
        expect.objectContaining({
          workspaceId: workspaceB!.id,
          operatorId: 'op-b',
          role: 'owner',
        }),
      ])
    );
    expect(db.settings.find((item) => item.id === 'acc-a')?.workspaceId).toBe(
      workspaceA!.id
    );
    expect(db.settings.find((item) => item.id === 'acc-b')?.workspaceId).toBe(
      workspaceB!.id
    );
    expect(db.automations[0]?.accountId).toBe('op-a');
    expect(db.operators[0]?.role).toBe('admin');
  });
});

describe('workspace access', () => {
  it('lets two members of the same workspace see the same Instagram account', () => {
    const db = migratedPair();
    const workspaceA = db.workspaces.find((item) => item.ownerId === 'op-a')!;
    const member = operator('op-c');
    db.operators.push(member);
    joinWorkspace(db, member, workspaceA.id, 'agent', NOW);

    const ownerAccounts = accountsVisibleTo(db, db.operators[0]!, workspaceA.id);
    const memberAccounts = accountsVisibleTo(db, member, workspaceA.id);

    expect(ownerAccounts.map((item) => item.id)).toEqual(['acc-a']);
    expect(memberAccounts.map((item) => item.id)).toEqual(['acc-a']);
    expect(db.settings).toHaveLength(2);
  });

  it('does not mix Instagram accounts when an operator belongs to two workspaces', () => {
    const db = migratedPair();
    const workspaceA = db.workspaces.find((item) => item.ownerId === 'op-a')!;
    const workspaceB = db.workspaces.find((item) => item.ownerId === 'op-b')!;
    const member = db.operators[1]!;
    joinWorkspace(db, member, workspaceA.id, 'agent', NOW);

    expect(
      accountsVisibleTo(db, member, workspaceA.id).map((item) => item.id)
    ).toEqual(['acc-a']);
    expect(
      accountsVisibleTo(db, member, workspaceB.id).map((item) => item.id)
    ).toEqual(['acc-b']);
    expect(canAccessWorkspace(db, member, workspaceA.id)).toBe(true);
    expect(canAccessWorkspace(db, db.operators[0]!, workspaceB.id)).toBe(true);
    expect(
      canAccessWorkspace(db, operator('stranger'), workspaceA.id)
    ).toBe(false);
  });
});

describe('workspace invite', () => {
  it('places the invitee in the current workspace and reuses the shared account', () => {
    const db = emptyDatabase();
    db.operators.push(operator('op-a', 'admin'));
    provisionOperator(db, db.operators[0]!, NOW);
    const workspaceId = db.workspaces[0]!.id;
    const sharedAccountId = db.settings[0]!.id;
    const accountsBefore = db.settings.length;

    const invitee = operator('op-invitee');
    const accepted = acceptWorkspaceInvite(db, {
      operator: invitee,
      workspaceId,
      role: 'agent',
      now: NOW,
    });

    expect(accepted.accountId).toBe(sharedAccountId);
    expect(db.settings).toHaveLength(accountsBefore);
    expect(
      db.members.some(
        (item) =>
          item.workspaceId === workspaceId &&
          item.operatorId === invitee.id &&
          item.role === 'agent'
      )
    ).toBe(true);
    expect(
      accountsVisibleTo(db, invitee, workspaceId).map((item) => item.id)
    ).toEqual([sharedAccountId]);
  });
});

describe('installation orchestration', () => {
  it('lets only the installation admin read workspace metrics', () => {
    const db = migratedPair();
    const admin = db.operators[0]!;
    const member = db.operators[1]!;
    const range = {
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T00:00:00.000Z',
    };

    expect(canOpenOrchestration(admin)).toBe(true);
    expect(canOpenOrchestration(member)).toBe(false);

    const metrics = installationMetrics(db, range);
    expect(metrics.activeWorkspaces).toBe(2);
    expect(metrics.members).toBe(2);
    expect(metrics.instagramConnected).toBe(1);
    expect(metrics.demoAccounts).toBe(1);
    expect(metrics.accountsWithoutToken).toBe(0);
    expect(metrics.lastActivity).toBeTruthy();

    const rows = workspaceRows(db, { ...range, search: 'Cliente A' });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toMatch(/op-a|Cliente A|Marca/i);
    expect(rows[0]?.ownerName).toBe('op-a');
    expect(rows[0]?.status).toBe('active');
    expect(rows[0]?.instagram).toBe('demo');
    expect(rows[0]?.members).toBe(1);
  });
});

describe('workspace session', () => {
  it('stores workspace and keeps old cookies readable', () => {
    const signed = signSession('op-a', 'acc-a', 'ws-a');
    expect(readSession(signed)).toEqual({
      operatorId: 'op-a',
      accountId: 'acc-a',
      workspaceId: 'ws-a',
    });

    const legacy = signSession('op-a', 'acc-a');
    expect(readSession(legacy)).toEqual({
      operatorId: 'op-a',
      accountId: 'acc-a',
      workspaceId: null,
    });
  });
});

describe('workspace creation', () => {
  it('creates a client workspace with an owner and a demo Instagram account', () => {
    const db = emptyDatabase();
    db.operators.push(operator('op-a', 'admin'));
    provisionOperator(db, db.operators[0]!, NOW);

    const created = createWorkspace(db, {
      name: 'Cliente Novo',
      ownerId: 'op-a',
      now: NOW,
    });

    expect(db.workspaces.some((item) => item.id === created.id)).toBe(true);
    expect(
      db.members.some(
        (item) =>
          item.workspaceId === created.id &&
          item.operatorId === 'op-a' &&
          item.role === 'owner'
      )
    ).toBe(true);
    expect(
      db.settings.some((item) => item.workspaceId === created.id)
    ).toBe(true);
  });
});
