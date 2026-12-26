import fs from 'node:fs';
import path from 'node:path';

import type { ConnectedAccount } from './oauth';
import { decryptSecret, encryptSecret } from './secrets';

export type OAuthPending = {
  id: string;
  operatorId: string;
  accountId: string;
  workspaceId?: string;
  appId: string;
  appSecret: string;
  loginHost: 'facebook' | 'instagram';
  expiresAt: string;
  options: ConnectedAccount[];
  userToken?: string;
  userTokenExpiresAt?: string;
  grantedScopes?: string[];
};

function pendingPath(): string {
  const dir = process.env.IG_DATA_DIR || path.join(process.cwd(), 'data', 'ig');
  return path.join(dir, 'oauth-pending.json');
}

function writeAll(rows: OAuthPending[]): void {
  const file = pendingPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(
    tmp,
    JSON.stringify({ encrypted: encryptSecret(JSON.stringify(rows)) }),
    { mode: 0o600 }
  );
  fs.renameSync(tmp, file);
}

function readAll(): OAuthPending[] {
  const file = pendingPath();
  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as
    | { encrypted: string }
    | OAuthPending;
  let rows: OAuthPending[];
  if ('encrypted' in raw) {
    rows = JSON.parse(decryptSecret(raw.encrypted)) as OAuthPending[];
  } else {
    rows = [raw];
  }
  const active = rows.filter(
    (row) => new Date(row.expiresAt).getTime() >= Date.now()
  );
  if (!('encrypted' in raw) || active.length !== rows.length) writeAll(active);
  return active;
}

export function saveOAuthPending(pending: OAuthPending): void {
  const rows = readAll().filter((row) => row.id !== pending.id);
  rows.push(pending);
  writeAll(rows);
}

export function readOAuthPending(id: string): OAuthPending | null {
  return readAll().find((row) => row.id === id) ?? null;
}

export function clearOAuthPending(id?: string): void {
  if (!id) {
    const file = pendingPath();
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return;
  }
  const rows = readAll().filter((row) => row.id !== id);
  if (rows.length) writeAll(rows);
  else {
    const file = pendingPath();
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}
