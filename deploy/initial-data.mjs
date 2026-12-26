import crypto from 'node:crypto';
import zlib from 'node:zlib';

export function decodeInitialData(payload, key) {
  if (!/^[0-9a-fA-F]{64}$/.test(key || '')) {
    throw new Error('IG_DATA_KEY inválida.');
  }
  const buffer = Buffer.from(payload, 'base64url');
  if (buffer.length < 29) throw new Error('Dados iniciais inválidos.');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    Buffer.from(key, 'hex'),
    buffer.subarray(0, 12)
  );
  decipher.setAuthTag(buffer.subarray(12, 28));
  const compressed = Buffer.concat([
    decipher.update(buffer.subarray(28)),
    decipher.final(),
  ]);
  const data = JSON.parse(
    zlib.gunzipSync(compressed, { maxOutputLength: 50 * 1024 * 1024 }).toString('utf8')
  );
  if (
    !data ||
    !Array.isArray(data.operators) ||
    !data.operators.some((operator) => operator.role === 'admin')
  ) {
    throw new Error('Os dados iniciais precisam conter um administrador.');
  }
  return data;
}

export async function restoreInitialData({
  payload,
  key,
  required,
  isEmpty,
  importData,
}) {
  if (!(await isEmpty())) return 'existing';
  if (!payload) {
    if (required) throw new Error('COMENTAAI_INITIAL_DATA ausente.');
    return 'empty';
  }
  const data = decodeInitialData(payload, key);
  await importData(data);
  return 'imported';
}
