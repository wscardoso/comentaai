import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emptyDatabase, IgStore } from '@/lib/ig/store';
import type { Database, Operator, WorkspaceRole } from '@/lib/ig/types';
import { createWorkspace, joinWorkspace } from '@/lib/ig/workspace';

const state = vi.hoisted(() => ({
  store: null as unknown as IgStore,
  operatorId: '',
  workspaceId: '',
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock('@/lib/ig/store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ig/store')>()),
  getStore: () => state.store,
}));
vi.mock('./server', () => ({
  SESSION_COOKIE: 'ig_session',
  requirePanel: async () => {
    const db = state.store.read((current) => current);
    return {
      operator: { ...db.operators.find((item) => item.id === state.operatorId)! },
      workspace: db.workspaces.find((item) => item.id === state.workspaceId)!,
      settings: db.settings.find((item) => item.workspaceId === state.workspaceId)!,
    };
  },
}));

import { canChangePlatformName } from '@/lib/ig/platform';
import { saveSettings } from './actions';

function operator(id: string, day: number, role: Operator['role']): Operator {
  return {
    id,
    name: id,
    email: `${id}@example.com`,
    passwordHash: 'x',
    role,
    createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  };
}

let db: Database;

beforeEach(() => {
  db = emptyDatabase();
  db.platformName = 'Comenta AI';
  const general = operator('general', 15, 'admin');
  const owner = operator('owner', 16, 'member');
  const manager = operator('manager', 17, 'member');
  const otherAdmin = operator('other-admin', 18, 'admin');
  db.operators.push(owner, otherAdmin, general, manager);
  const workspace = createWorkspace(db, {
    name: 'Cliente',
    ownerId: owner.id,
    now: owner.createdAt,
    clean: true,
  });
  joinWorkspace(db, manager, workspace.id, 'manager' as WorkspaceRole, manager.createdAt);
  for (const item of db.settings) item.panelTitle = 'Comenta AI';
  state.store = new IgStore(db);
  state.workspaceId = workspace.id;
  state.operatorId = general.id;
});

async function save(platform?: string) {
  const form = new FormData();
  if (platform !== undefined) form.set('platformName', platform);
  form.set('accountName', 'Conta atualizada');
  form.set('graphVersion', 'v23.0');
  form.set('loginHost', 'facebook');
  form.set('verifyToken', 'verify-token');
  form.set('sandbox', 'on');
  try {
    await saveSettings(form);
  } catch (error) {
    return decodeURIComponent((error as Error).message.replace(/\+/g, ' '));
  }
  return '';
}

describe('platform name permissions', () => {
  it('allows the original general administrator to change the name', async () => {
    expect(canChangePlatformName(db, 'general')).toBe(true);
    expect(await save('Nova plataforma')).toContain('aviso=salvo');
    expect(db.platformName).toBe('Nova plataforma');
    expect(db.settings.every((item) => item.panelTitle === 'Nova plataforma')).toBe(true);
  });

  it.each(['owner', 'manager', 'other-admin'])(
    'rejects a platform name change by %s',
    async (id) => {
      state.operatorId = id;
      expect(canChangePlatformName(db, id)).toBe(false);
      expect(await save('Outro nome')).toContain('aviso=salvo');
      expect(db.platformName).toBe('Comenta AI');
      expect(db.settings.every((item) => item.panelTitle === 'Comenta AI')).toBe(true);
      expect(db.settings[0].accountName).toBe('Conta atualizada');
    }
  );

  it.each([undefined, ''])(
    'allows other users to save account settings without a platform name (%s)',
    async (value) => {
      state.operatorId = 'owner';
      expect(await save(value)).toContain('aviso=salvo');
      expect(db.platformName).toBe('Comenta AI');
      expect(db.settings[0].accountName).toBe('Conta atualizada');
    }
  );

  it('denies unknown users and a general administrator who lost admin access', () => {
    expect(canChangePlatformName(db, 'unknown')).toBe(false);
    db.operators.find((item) => item.id === 'general')!.role = 'member';
    expect(canChangePlatformName(db, 'general')).toBe(false);
    expect(canChangePlatformName(db, 'other-admin')).toBe(false);
  });
});
