import { describe, expect, it } from 'vitest';

import {
  addLaunchGroup,
  createLaunch,
  destinationForAutomation,
  enterLaunch,
} from '../ig/launch';
import { emptyDatabase } from '../ig/store';
import type { Automation } from '../ig/types';
import {
  assignLegacyNumber,
  numberForAccount,
  readNumberSession,
  saveNumberSession,
  upsertWhatsAppNumber,
  whatsappLink,
} from './whatsapp';

const NOW = '2026-12-26T18:00:00.000Z';

function setup() {
  const db = emptyDatabase();
  for (const accountId of ['a', 'b']) {
    db.settings.push({
      id: accountId,
      operatorId: 'op',
      workspaceId: 'ws',
      sandbox: false,
      panelTitle: 'ComentaAI',
      accountName: accountId,
      igUsername: accountId,
      igUserId: accountId,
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
    });
  }
  return db;
}

describe('WhatsApp per clinic', () => {
  it('keeps separate sessions and group occupancy for clinics in one workspace', () => {
    const db = setup();
    upsertWhatsAppNumber(db, {
      workspaceId: 'ws', accountId: 'a', phone: '5531999990001', now: NOW,
    });
    upsertWhatsAppNumber(db, {
      workspaceId: 'ws', accountId: 'b', phone: '5531999990002', now: NOW,
    });
    saveNumberSession(db, 'ws', 'session-a', NOW, 'a');
    expect(readNumberSession(db, 'ws', 'a')).toBe('session-a');
    expect(readNumberSession(db, 'ws', 'b')).toBeNull();

    for (const accountId of ['a', 'b']) {
      const launch = createLaunch(db, {
        workspaceId: 'ws', accountId, operatorId: 'op',
        name: `Launch ${accountId}`, capacity: 10, margin: 0, now: NOW,
      });
      addLaunchGroup(db, {
        launchId: launch.id, name: 'Group',
        inviteUrl: `https://chat.whatsapp.com/${accountId}`, now: NOW,
      });
      enterLaunch(db, { slug: launch.slug, now: NOW });
    }
    expect(db.launchGroups.map((group) => group.filled)).toEqual([0, 1]);
  });

  it('rejects the same phone for another clinic', () => {
    const db = setup();
    upsertWhatsAppNumber(db, {
      workspaceId: 'ws', accountId: 'a', phone: '5531999990001', now: NOW,
    });
    expect(() =>
      upsertWhatsAppNumber(db, {
        workspaceId: 'ws', accountId: 'b', phone: '+55 31 99999-0001', now: NOW,
      })
    ).toThrow(/outra conta/);
  });

  it('creates a direct WhatsApp destination without pairing or launching', () => {
    const db = setup();
    const number = upsertWhatsAppNumber(db, {
      workspaceId: 'ws', accountId: 'a', phone: '5531999990001', now: NOW,
    });
    number.status = 'disconnected';
    const automation = {
      accountId: 'a',
      destination: 'whatsapp',
      linkUrl: '',
      whatsappMessage: 'Olá, quero agendar',
    } as Automation;
    expect(destinationForAutomation(db, automation, 'https://example.com')).toBe(
      whatsappLink('5531999990001', 'Olá, quero agendar')
    );
    expect(whatsappLink('5531999990001', 'Olá')).toBe(
      'https://wa.me/5531999990001?text=Ol%C3%A1'
    );
  });

  it('assigns a legacy number only when requested', () => {
    const db = setup();
    const legacy = upsertWhatsAppNumber(db, {
      workspaceId: 'ws', phone: '5531999990001', now: NOW,
    });
    expect(numberForAccount(db, 'ws', 'a')).toBeNull();
    assignLegacyNumber(db, 'ws', legacy.id, 'a', NOW);
    expect(numberForAccount(db, 'ws', 'a')?.id).toBe(legacy.id);
  });
});
