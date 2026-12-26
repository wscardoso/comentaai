import crypto from 'node:crypto';
import zlib from 'node:zlib';

import { describe, expect, it, vi } from 'vitest';

import { decodeInitialData, restoreInitialData } from '../../../deploy/initial-data.mjs';

const key = 'ab'.repeat(32);

function encode(value: unknown) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  const compressed = zlib.gzipSync(JSON.stringify(value));
  const data = Buffer.concat([cipher.update(compressed), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
}

const initial = {
  operators: [{ id: 'admin', role: 'admin' }],
  workspaces: [{ id: 'ws' }],
};

describe('initial production data', () => {
  it('decodes encrypted and compressed data', () => {
    expect(decodeInitialData(encode(initial), key)).toEqual(initial);
  });

  it('rejects data encrypted with another key or altered data', () => {
    expect(() => decodeInitialData(encode(initial), 'cd'.repeat(32))).toThrow();
    const data = Buffer.from(encode(initial), 'base64url');
    data[data.length - 1] ^= 1;
    expect(() => decodeInitialData(data.toString('base64url'), key)).toThrow();
  });

  it('imports into an empty database', async () => {
    const importData = vi.fn();
    await expect(
      restoreInitialData({
        payload: encode(initial),
        key,
        required: true,
        isEmpty: async () => true,
        importData,
      })
    ).resolves.toBe('imported');
    expect(importData).toHaveBeenCalledWith(initial);
  });

  it('preserves an existing database', async () => {
    const importData = vi.fn();
    await expect(
      restoreInitialData({
        payload: encode(initial),
        key,
        required: true,
        isEmpty: async () => false,
        importData,
      })
    ).resolves.toBe('existing');
    expect(importData).not.toHaveBeenCalled();
  });

  it('prevents starting an empty installation when initial data is required', async () => {
    const importData = vi.fn();
    await expect(
      restoreInitialData({
        payload: '',
        key,
        required: true,
        isEmpty: async () => true,
        importData,
      })
    ).rejects.toThrow();
    await expect(
      restoreInitialData({
        payload: encode({ operators: [] }),
        key,
        required: true,
        isEmpty: async () => true,
        importData,
      })
    ).rejects.toThrow();
    expect(importData).not.toHaveBeenCalled();
  });
});
