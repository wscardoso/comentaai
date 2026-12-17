import fs from 'node:fs';
import path from 'node:path';

import type { ConnectedAccount } from './oauth';

export type OAuthPending = {
  id: string;
  operatorId: string;
  accountId: string;
  appId: string;
  appSecret: string;
  loginHost: 'facebook' | 'instagram';
  expiresAt: string;
  options: ConnectedAccount[];
};

function pendingPath(): string {
  const dir = process.env.IG_DATA_DIR || path.join(process.cwd(), 'data', 'ig');
  return path.join(dir, 'oauth-pending.json');
}

export function saveOAuthPending(pending: OAuthPending): void {
  const file = pendingPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(pending), 'utf8');
}

export function readOAuthPending(id: string): OAuthPending | null {
  const file = pendingPath();
  if (!fs.existsSync(file)) return null;
  try {
    const pending = JSON.parse(fs.readFileSync(file, 'utf8')) as OAuthPending;
    if (pending.id !== id) return null;
    if (new Date(pending.expiresAt).getTime() < Date.now()) {
      clearOAuthPending();
      return null;
    }
    return pending;
  } catch {
    return null;
  }
}

export function clearOAuthPending(): void {
  const file = pendingPath();
  if (fs.existsSync(file)) fs.unlinkSync(file);
}
