import 'server-only';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { createGraphClient, createSandboxClient } from '@/lib/ig/graph';
import { decryptSecret, readSession } from '@/lib/ig/secrets';
import { getStore } from '@/lib/ig/store';
import type {
  IgMessagingClient,
  Operator,
  Settings,
} from '@/lib/ig/types';

export const SESSION_COOKIE = 'ig_session';

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 14 * 24 * 60 * 60,
  };
}

export function platformName(): string {
  const name = getStore().read((db) => db.platformName)?.trim();
  return name && name.length >= 2 ? name : 'ComentaAI';
}

export async function currentOperator(): Promise<Operator | null> {
  const jar = await cookies();
  const session = readSession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return getStore().read(
    (db) =>
      db.operators.find((item) => item.id === session.operatorId) ?? null
  );
}

export async function requirePanel(): Promise<{
  operator: Operator;
  settings: Settings;
  accounts: Settings[];
}> {
  const jar = await cookies();
  const session = readSession(jar.get(SESSION_COOKIE)?.value);
  if (!session) redirect('/entrar');
  const operator = getStore().read(
    (db) =>
      db.operators.find((item) => item.id === session.operatorId) ?? null
  );
  if (!operator) redirect('/entrar');
  const accounts = getStore().read((db) =>
    db.settings.filter((item) => item.operatorId === operator.id)
  );
  const settings =
    accounts.find((item) => item.id === session.accountId) ?? accounts[0];
  if (!settings) redirect('/entrar');
  return { operator, settings, accounts };
}

export function requireAdmin(operator: Operator): void {
  if (operator.role !== 'admin') {
    redirect('/?erro=Só+o+administrador+pode+fazer+isso');
  }
}

export async function requestOrigin(): Promise<string> {
  const fromEnv = (process.env.APP_URL || process.env.PUBLIC_ORIGIN || '').trim();
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const incoming = await headers();
  const proto =
    incoming.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? 'http';
  const host =
    incoming.get('x-forwarded-host')?.split(',')[0]?.trim() ??
    incoming.get('host');
  if (!host) return 'http://localhost:3000';
  return `${proto}://${host}`;
}

export function accessTokenOf(settings: Settings): string | null {
  if (!settings.accessTokenEnc) return null;
  try {
    return decryptSecret(settings.accessTokenEnc);
  } catch {
    return null;
  }
}

export function appSecretOf(settings: Settings): string | null {
  if (!settings.appSecretEnc) return null;
  try {
    return decryptSecret(settings.appSecretEnc);
  } catch {
    return null;
  }
}

export function clientFor(
  settings: Settings,
  token: string | null
): IgMessagingClient {
  if (settings.sandbox || !token || !settings.igUserId)
    return createSandboxClient();
  return createGraphClient({
    loginHost: settings.loginHost,
    graphVersion: settings.graphVersion || 'v23.0',
    accessToken: token,
    pageId: settings.pageId,
    igUserId: settings.igUserId,
  });
}

export function formatSaoPaulo(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function saoPauloInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00-03:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}
