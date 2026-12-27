import { describe, expect, it } from 'vitest';

import { emptyDatabase } from './store';
import type { Operator } from './types';
import { createWorkspace, joinWorkspace, renameWorkspace } from './workspace';

const NOW = '2026-12-27T01:25:00.000Z';
const LATER = '2026-12-27T01:30:00.000Z';

function operator(id: string, role: Operator['role'] = 'member'): Operator {
  return {
    id,
    name: id,
    email: `${id}@example.com`,
    passwordHash: 'x',
    role,
    createdAt: NOW,
  };
}

function setup() {
  const db = emptyDatabase();
  const owner = operator('owner');
  const admin = operator('admin', 'admin');
  const agent = operator('agent');
  const outsider = operator('outsider');
  db.operators.push(owner, admin, agent, outsider);
  const first = createWorkspace(db, {
    name: 'Digitall Force | Marketing especializado em Clínicas',
    ownerId: owner.id,
    now: NOW,
    clean: true,
  });
  const second = createWorkspace(db, {
    name: 'DigiOdonto',
    ownerId: outsider.id,
    now: NOW,
    clean: true,
  });
  joinWorkspace(db, agent, first.id, 'agent', NOW);
  return { db, owner, admin, agent, outsider, first, second };
}

describe('renameWorkspace', () => {
  it('renames only the selected workspace', () => {
    const { db, owner, first, second } = setup();
    const accounts = structuredClone(db.settings);
    expect(
      renameWorkspace(db, {
        operator: owner,
        workspaceId: first.id,
        name: '  Digitall Force  ',
        now: LATER,
      })
    ).toBeNull();
    expect(first.name).toBe('Digitall Force');
    expect(first.updatedAt).toBe(LATER);
    expect(second.name).toBe('DigiOdonto');
    expect(db.settings).toEqual(accounts);
  });

  it('allows an administrator to rename a workspace', () => {
    const { db, admin, first } = setup();
    expect(
      renameWorkspace(db, {
        operator: admin,
        workspaceId: first.id,
        name: 'Digitall Force',
        now: LATER,
      })
    ).toBeNull();
    expect(first.name).toBe('Digitall Force');
  });

  it('rejects unauthorized operators and missing workspaces', () => {
    const { db, admin, agent, outsider, first } = setup();
    for (const person of [agent, outsider]) {
      expect(
        renameWorkspace(db, {
          operator: person,
          workspaceId: first.id,
          name: 'Outro',
          now: LATER,
        })
      ).toBeTruthy();
    }
    expect(
      renameWorkspace(db, {
        operator: admin,
        workspaceId: 'missing',
        name: 'Outro',
        now: LATER,
      })
    ).toBeTruthy();
    expect(first.name).toBe(
      'Digitall Force | Marketing especializado em Clínicas'
    );
  });

  it('rejects invalid names', () => {
    const { db, owner, first } = setup();
    for (const name of ['', '   ', 'a', 'x'.repeat(81)]) {
      expect(
        renameWorkspace(db, {
          operator: owner,
          workspaceId: first.id,
          name,
          now: LATER,
        })
      ).toBeTruthy();
    }
    expect(first.updatedAt).toBe(NOW);
  });
});
