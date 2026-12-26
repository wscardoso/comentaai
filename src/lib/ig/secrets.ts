import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const IV_LENGTH = 12;

function dataDir(): string {
  return process.env.IG_DATA_DIR || path.join(process.cwd(), 'data', 'ig');
}

function encryptionKey(): Buffer {
  const fromEnv = process.env.IG_DATA_KEY || '';
  if (/^[0-9a-fA-F]{64}$/.test(fromEnv)) return Buffer.from(fromEnv, 'hex');

  const fallback = process.env.ENCRYPTION_KEY || '';
  if (/^[0-9a-fA-F]{64}$/.test(fallback)) return Buffer.from(fallback, 'hex');

  const file = path.join(dataDir(), 'data.key');
  if (fs.existsSync(file)) {
    const stored = fs.readFileSync(file, 'utf8').trim();
    if (/^[0-9a-fA-F]{64}$/.test(stored)) return Buffer.from(stored, 'hex');
  }
  fs.mkdirSync(dataDir(), { recursive: true });
  const created = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, created, { mode: 0o600 });
  return Buffer.from(created, 'hex');
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plain, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString('hex'),
    tag.toString('hex'),
    ciphertext.toString('hex'),
  ].join(':');
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('invalid secret payload');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

export function sessionSecret(): string {
  if (
    process.env.IG_SESSION_SECRET &&
    process.env.IG_SESSION_SECRET.length >= 16
  ) {
    return process.env.IG_SESSION_SECRET;
  }
  const file = path.join(dataDir(), 'session.key');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  fs.mkdirSync(dataDir(), { recursive: true });
  const created = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, created, { mode: 0o600 });
  return created;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const next = crypto.scryptSync(password, salt, 64);
  const current = Buffer.from(hash, 'hex');
  if (current.length !== next.length) return false;
  return crypto.timingSafeEqual(current, next);
}

export type SessionPayload = {
  operatorId: string;
  accountId: string | null;
  workspaceId: string | null;
};

export function signSession(
  operatorId: string,
  accountId: string | null = null,
  workspaceId: string | null = null,
  now = Date.now()
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: operatorId,
      acc: accountId,
      ws: workspaceId,
      exp: now + 14 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function readSession(
  token: string | undefined,
  now = Date.now()
): SessionPayload | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', sessionSecret())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const body = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as {
      sub?: string;
      acc?: string | null;
      ws?: string | null;
      exp?: number;
    };
    if (!body.sub || typeof body.exp !== 'number' || body.exp < now)
      return null;
    return {
      operatorId: body.sub,
      accountId: typeof body.acc === 'string' ? body.acc : null,
      workspaceId: typeof body.ws === 'string' ? body.ws : null,
    };
  } catch {
    return null;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
