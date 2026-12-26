import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { sendMail } from './mail';
import { productionConfigErrors, signupAllowed } from './production';
import { openFileStore } from './store';

const valid = {
  IG_DATA_KEY: 'a'.repeat(64),
  IG_SESSION_SECRET: 'b'.repeat(32),
  CRON_SECRET: 'c'.repeat(32),
  DATABASE_URL: 'postgresql://user:pass@db:5432/comentaai',
  APP_URL: 'https://comentaai.example.com',
};

describe('production configuration', () => {
  it('accepts complete configuration and names missing variables', () => {
    expect(productionConfigErrors(valid)).toEqual([]);
    expect(productionConfigErrors({})).toEqual([
      'IG_DATA_KEY',
      'IG_SESSION_SECRET',
      'CRON_SECRET',
      'DATABASE_URL',
      'APP_URL',
    ]);
  });

  it('allows public signup only for the first administrator', () => {
    expect(signupAllowed(0)).toBe(true);
    expect(signupAllowed(1)).toBe(false);
  });

  it('does not log password reset links in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SMTP_HOST', '');
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await sendMail({
        to: 'a@example.com',
        subject: 'Reset',
        text: 'https://example.com/redefinir-senha?token=secret',
      });
      expect(JSON.stringify([log.mock.calls, error.mock.calls])).not.toContain(
        'token=secret'
      );
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });

  it('preserves an unreadable file database', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'comentaai-store-'));
    const file = path.join(dir, 'db.json');
    try {
      fs.writeFileSync(file, '{broken');
      expect(() => openFileStore(dir)).toThrow();
      expect(fs.readFileSync(file, 'utf8')).toBe('{broken');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
