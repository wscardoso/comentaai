import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  clearOAuthPending,
  readOAuthPending,
  saveOAuthPending,
  type OAuthPending,
} from './oauth-pending';

let dir: string;
const previous = process.env.IG_DATA_DIR;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oauth-pending-'));
  process.env.IG_DATA_DIR = dir;
});

afterEach(() => {
  if (previous === undefined) delete process.env.IG_DATA_DIR;
  else process.env.IG_DATA_DIR = previous;
  fs.rmSync(dir, { recursive: true, force: true });
});

function pending(id: string, expiresAt = Date.now() + 60_000): OAuthPending {
  return {
    id,
    operatorId: 'op',
    accountId: 'acc',
    appId: 'app',
    appSecret: 'private-secret',
    loginHost: 'facebook',
    expiresAt: new Date(expiresAt).toISOString(),
    options: [],
  };
}

describe('pending OAuth connections', () => {
  it('encrypts pending credentials and keeps connections independent', () => {
    saveOAuthPending(pending('one'));
    saveOAuthPending(pending('two'));
    const disk = fs
      .readdirSync(dir)
      .map((name) => fs.readFileSync(path.join(dir, name), 'utf8'))
      .join('');
    expect(disk).not.toContain('private-secret');
    expect(readOAuthPending('one')?.appSecret).toBe('private-secret');
    clearOAuthPending('one');
    expect(readOAuthPending('one')).toBeNull();
    expect(readOAuthPending('two')?.id).toBe('two');
  });

  it('discards expired connections', () => {
    saveOAuthPending(pending('old', Date.now() - 1000));
    expect(readOAuthPending('old')).toBeNull();
  });
});
