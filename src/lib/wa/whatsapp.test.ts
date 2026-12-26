import { describe, expect, it } from 'vitest';

import { rememberContact, timelineOf } from '../ig/contact';
import { addLaunchGroup, createLaunch, enterLaunch } from '../ig/launch';
import { decryptSecret } from '../ig/secrets';
import { emptyDatabase } from '../ig/store';
import {
  applyGroupOccupancy,
  numberInWorkspace,
  recordGroupJoin,
  recordGroupLeave,
  saveNumberSession,
  upsertWhatsAppNumber,
  whatsappState,
} from './whatsapp';

const NOW = '2026-12-25T18:00:00.000Z';

function seedLaunch(capacity = 3) {
  const db = emptyDatabase();
  db.workspaces.push({
    id: 'ws-a',
    name: 'A',
    status: 'active',
    ownerId: 'op',
    createdAt: NOW,
    updatedAt: NOW,
  });
  const launch = createLaunch(db, {
    workspaceId: 'ws-a',
    accountId: 'acc',
    operatorId: 'op',
    name: 'Turma real',
    capacity,
    margin: 0,
    now: NOW,
  });
  addLaunchGroup(db, {
    launchId: launch.id,
    name: 'Grupo 1',
    inviteUrl: 'https://chat.whatsapp.com/grupo-1',
    now: NOW,
  });
  addLaunchGroup(db, {
    launchId: launch.id,
    name: 'Grupo 2',
    inviteUrl: 'https://chat.whatsapp.com/grupo-2',
    now: NOW,
  });
  return { db, launch };
}

describe('whatsapp number and real occupancy', () => {
  it('marks the group full from real occupancy and sends the next click to group 2', () => {
    const { db, launch } = seedLaunch(3);
    upsertWhatsAppNumber(db, {
      workspaceId: 'ws-a',
      phone: '5531999999999',
      now: NOW,
    });
    const number = numberInWorkspace(db, 'ws-a');
    number!.accountId = 'acc';
    number!.status = 'connected';

    for (let index = 1; index <= 4; index += 1) {
      enterLaunch(db, {
        slug: launch.slug,
        now: NOW,
        igsid: `user-${index}`,
      });
    }
    expect(db.launchGroups.find((item) => item.name === 'Grupo 1')?.filled).toBe(
      0
    );

    applyGroupOccupancy(db, {
      groupId: db.launchGroups[0]!.id,
      filled: 3,
      now: NOW,
    });
    expect(db.launchGroups[0]?.status).toBe('full');
    const next = enterLaunch(db, {
      slug: launch.slug,
      now: NOW,
      igsid: 'user-5',
    });
    expect(next?.inviteUrl).toBe('https://chat.whatsapp.com/grupo-2');
  });

  it('records the join on the person who clicked the stable link', () => {
    const { db, launch } = seedLaunch(3);
    const contact = rememberContact(db, {
      workspaceId: 'ws-a',
      accountId: 'acc',
      igsid: 'ig-1',
      username: 'ana',
      kind: 'click',
      eventId: null,
      automationId: null,
      text: 'clique',
      now: NOW,
    });
    enterLaunch(db, {
      slug: launch.slug,
      now: NOW,
      igsid: 'ig-1',
      contactId: contact!.id,
    });
    recordGroupJoin(db, {
      groupId: db.launchGroups[0]!.id,
      phone: '5531888888888',
      now: NOW,
    });
    expect(timelineOf(db, contact!.id).some((item) => item.kind === 'join')).toBe(
      true
    );
    expect(db.launchGroups[0]?.filled).toBe(1);
  });

  it('stores the session encrypted and isolates numbers by workspace', () => {
    const db = emptyDatabase();
    upsertWhatsAppNumber(db, {
      workspaceId: 'ws-a',
      phone: '5531999999999',
      now: NOW,
    });
    saveNumberSession(db, 'ws-a', '{"creds":true}', NOW);
    const row = numberInWorkspace(db, 'ws-a');
    expect(row?.sessionEnc).toBeTruthy();
    expect(row?.sessionEnc).not.toContain('creds');
    expect(decryptSecret(row!.sessionEnc!)).toBe('{"creds":true}');
    expect(numberInWorkspace(db, 'ws-b')).toBeNull();
    expect(whatsappState(db, 'ws-a')).toBe('connected');
    expect(whatsappState(db, 'ws-b')).toBe('none');
  });

  it('keeps click occupancy when the workspace has no connected number', () => {
    const { db, launch } = seedLaunch(1);
    const first = enterLaunch(db, {
      slug: launch.slug,
      now: NOW,
      igsid: 'a',
    });
    expect(first?.inviteUrl).toBe('https://chat.whatsapp.com/grupo-1');
    expect(db.launchGroups[0]?.filled).toBe(1);
    expect(db.launchGroups[0]?.status).toBe('full');
  });

  it('reopens the group after a real leave and keeps the other workspace untouched', () => {
    const { db, launch } = seedLaunch(1);
    upsertWhatsAppNumber(db, {
      workspaceId: 'ws-a',
      phone: '5531999999999',
      now: NOW,
    });
    numberInWorkspace(db, 'ws-a')!.status = 'connected';
    db.workspaces.push({
      id: 'ws-b',
      name: 'B',
      status: 'active',
      ownerId: 'op-b',
      createdAt: NOW,
      updatedAt: NOW,
    });
    const other = createLaunch(db, {
      workspaceId: 'ws-b',
      accountId: 'acc-b',
      operatorId: 'op-b',
      name: 'Outro',
      capacity: 1,
      margin: 0,
      now: NOW,
    });
    addLaunchGroup(db, {
      launchId: other.id,
      name: 'Grupo B',
      inviteUrl: 'https://chat.whatsapp.com/grupo-b',
      now: NOW,
    });

    recordGroupJoin(db, {
      groupId: db.launchGroups[0]!.id,
      phone: '5531888888888',
      now: NOW,
    });
    expect(db.launchGroups[0]?.status).toBe('full');
    recordGroupLeave(db, {
      groupId: db.launchGroups[0]!.id,
      phone: '5531888888888',
      now: NOW,
    });
    expect(db.launchGroups[0]?.status).toBe('open');
    expect(db.launchGroups[0]?.filled).toBe(0);

    const otherClick = enterLaunch(db, {
      slug: other.slug,
      now: NOW,
      igsid: 'b-1',
    });
    expect(otherClick?.inviteUrl).toBe('https://chat.whatsapp.com/grupo-b');
    expect(
      db.launchGroups.find((item) => item.name === 'Grupo B')?.filled
    ).toBe(1);
    expect(launch.workspaceId).toBe('ws-a');
  });
});
