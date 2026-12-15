import crypto from 'node:crypto';

import type { InboundComment } from './types';

export type ParsedComment = {
  type: 'comment';
  igAccountId: string;
  source: 'comments' | 'live_comments';
  comment: InboundComment;
};

export type ParsedMessage = {
  type: 'message';
  igAccountId: string;
  senderId: string;
  text: string;
  mid: string;
};

export type ParsedItem = ParsedComment | ParsedMessage;

type Loose = Record<string, unknown>;

function asRecord(value: unknown): Loose | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Loose;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

export function verifyHubSignature(
  secret: string,
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (!secret || !signatureHeader?.startsWith('sha256=')) return false;
  const expected =
    'sha256=' +
    crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseWebhook(body: unknown): ParsedItem[] {
  const root = asRecord(body);
  const entries = Array.isArray(root?.entry) ? root.entry : [];
  const items: ParsedItem[] = [];

  for (const entryValue of entries) {
    const entry = asRecord(entryValue);
    if (!entry) continue;
    const igAccountId = asString(entry.id) ?? '';

    const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const messageValue of messaging) {
      const message = asRecord(messageValue);
      const payload = asRecord(message?.message);
      if (!message || !payload || payload.is_echo === true) continue;
      const text = asString(payload.text);
      const mid = asString(payload.mid);
      const sender = asString(asRecord(message.sender)?.id);
      if (!text || !mid || !sender) continue;
      items.push({
        type: 'message',
        igAccountId,
        senderId: sender,
        text,
        mid,
      });
    }

    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    const inlineField = asString(entry.field);
    const changeList = changes.length
      ? changes
      : inlineField
        ? [{ field: inlineField, value: entry.value }]
        : [];

    for (const changeValue of changeList) {
      const change = asRecord(changeValue);
      if (!change) continue;
      const field = asString(change.field);
      if (field !== 'comments' && field !== 'live_comments') continue;
      const value = asRecord(change.value);
      if (!value) continue;
      const commentId = asString(value.id);
      const text = asString(value.text) ?? '';
      const from = asRecord(value.from);
      const media = asRecord(value.media);
      const commenterId = asString(from?.id);
      const username = asString(from?.username) ?? '';
      if (!commentId || !commenterId) continue;
      if (!text) continue;
      items.push({
        type: 'comment',
        igAccountId,
        source: field,
        comment: {
          commentId,
          text,
          mediaId: asString(media?.id),
          mediaProductType: asString(media?.media_product_type),
          commenterId,
          username,
          commentedAt: null,
        },
      });
    }
  }

  return items;
}
