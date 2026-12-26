import { describe, expect, it } from 'vitest';

import { contactsInWorkspace } from './contact';
import { conversationsInWorkspace } from './inbox';
import { addLaunchGroup, createLaunch, groupsOf, launchesInWorkspace } from './launch';
import { emptyDatabase } from './store';
import type { Operator } from './types';
import {
  canConnectNumber,
  canCreateLaunch,
  canOpenOrchestration,
  canReplyInbox,
  joinWorkspace,
  membershipOf,
} from './workspace';

const NOW = '2026-12-15T15:00:00.000Z';

function operator(
  partial: Partial<Operator> & Pick<Operator, 'id' | 'role'>
): Operator {
  return {
    name: partial.id,
    email: `${partial.id}@exemplo.com`,
    passwordHash: 'x',
    createdAt: NOW,
    ...partial,
  };
}

describe('tenant isolation and roles', () => {
  it('keeps launch, group, person and conversation inside the workspace', () => {
    const db = emptyDatabase();
    db.workspaces.push(
      {
        id: 'ws-a',
        name: 'A',
        status: 'active',
        ownerId: 'owner-a',
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'ws-b',
        name: 'B',
        status: 'active',
        ownerId: 'owner-b',
        createdAt: NOW,
        updatedAt: NOW,
      }
    );
    db.settings.push(
      {
        id: 'acc-a',
        operatorId: 'owner-a',
        workspaceId: 'ws-a',
        sandbox: true,
        panelTitle: 'ComentaAI',
        accountName: 'A',
        igUsername: 'a',
        igUserId: 'ig-a',
        pageId: '',
        graphVersion: 'v23.0',
        loginHost: 'facebook',
        appId: '',
        appSecretEnc: null,
        verifyToken: 'v',
        accessTokenEnc: null,
        baselineReached: 0,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'acc-b',
        operatorId: 'owner-b',
        workspaceId: 'ws-b',
        sandbox: true,
        panelTitle: 'ComentaAI',
        accountName: 'B',
        igUsername: 'b',
        igUserId: 'ig-b',
        pageId: '',
        graphVersion: 'v23.0',
        loginHost: 'facebook',
        appId: '',
        appSecretEnc: null,
        verifyToken: 'v',
        accessTokenEnc: null,
        baselineReached: 0,
        createdAt: NOW,
        updatedAt: NOW,
      }
    );
    const launchA = createLaunch(db, {
      workspaceId: 'ws-a',
      accountId: 'acc-a',
      operatorId: 'owner-a',
      name: 'Lancamento A',
      capacity: 10,
      margin: 0,
      now: NOW,
    });
    addLaunchGroup(db, {
      launchId: launchA.id,
      name: 'Grupo A',
      inviteUrl: 'https://chat.whatsapp.com/a',
      now: NOW,
    });
    db.contacts.push({
      id: 'c-a',
      workspaceId: 'ws-a',
      accountId: 'acc-a',
      igsid: 'user-a',
      username: 'ana',
      waJid: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
    db.conversations.push({
      id: 'cv-a',
      workspaceId: 'ws-a',
      accountId: 'acc-a',
      contactId: 'c-a',
      channel: 'instagram',
      status: 'open',
      assigneeId: null,
      labels: [],
      lastMessageAt: NOW,
      windowExpiresAt: NOW,
      createdAt: NOW,
    });

    expect(launchesInWorkspace(db, 'ws-b')).toHaveLength(0);
    expect(
      groupsOf(db, launchA.id).every((item) => item.workspaceId === 'ws-a')
    ).toBe(true);
    expect(contactsInWorkspace(db, 'ws-b')).toHaveLength(0);
    expect(conversationsInWorkspace(db, 'ws-b')).toHaveLength(0);
    expect(
      db.launches.find(
        (item) => item.id === launchA.id && item.workspaceId === 'ws-b'
      )
    ).toBeUndefined();
  });

  it('blocks agent from launch and number, viewer from inbox, and keeps cross roles', () => {
    const db = emptyDatabase();
    const admin = operator({ id: 'admin', role: 'admin' });
    const owner = operator({ id: 'owner-a', role: 'member' });
    const agent = operator({ id: 'agent', role: 'member' });
    const viewer = operator({ id: 'viewer', role: 'member' });
    db.operators.push(admin, owner, agent, viewer);
    db.workspaces.push(
      {
        id: 'ws-a',
        name: 'A',
        status: 'active',
        ownerId: owner.id,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'ws-b',
        name: 'B',
        status: 'active',
        ownerId: 'owner-b',
        createdAt: NOW,
        updatedAt: NOW,
      }
    );
    joinWorkspace(db, owner, 'ws-a', 'owner', NOW);
    joinWorkspace(db, agent, 'ws-a', 'agent', NOW);
    joinWorkspace(db, viewer, 'ws-a', 'viewer', NOW);
    joinWorkspace(db, owner, 'ws-b', 'agent', NOW);

    expect(canCreateLaunch(db, agent, 'ws-a')).toBe(false);
    expect(canConnectNumber(db, agent, 'ws-a')).toBe(false);
    expect(canReplyInbox(db, viewer, 'ws-a')).toBe(false);
    expect(canReplyInbox(db, agent, 'ws-a')).toBe(true);
    expect(canCreateLaunch(db, owner, 'ws-a')).toBe(true);
    expect(canCreateLaunch(db, owner, 'ws-b')).toBe(false);
    expect(canReplyInbox(db, owner, 'ws-b')).toBe(true);
    expect(membershipOf(db, owner.id, 'ws-a')?.role).toBe('owner');
    expect(membershipOf(db, owner.id, 'ws-b')?.role).toBe('agent');
    expect(canOpenOrchestration(admin)).toBe(true);
    expect(canOpenOrchestration(owner)).toBe(false);
    expect(canOpenOrchestration(agent)).toBe(false);
  });
});
