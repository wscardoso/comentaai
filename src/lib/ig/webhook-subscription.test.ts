import { afterEach, describe, expect, it, vi } from 'vitest';

import type { IgStore } from './store';
import type { Database } from './types';
import { subscribeAccountWebhook } from './webhook-subscription';

vi.mock('./secrets', () => ({ decryptSecret: () => 'test-token' }));

function setup(loginHost: 'facebook' | 'instagram' = 'facebook') {
  const account = {
    id: 'account',
    sandbox: false,
    accessTokenEnc: 'encrypted',
    loginHost,
    igUserId: 'ig',
    pageId: 'page',
    graphVersion: 'v23.0',
    webhookStatus: null as string | null,
    webhookError: null as string | null,
  };
  const db = { settings: [account] } as unknown as Database;
  const store = {
    read: (fn: (db: Database) => unknown) => fn(db),
    transaction: async (fn: (db: Database) => unknown) => fn(db),
  } as unknown as IgStore;
  return { account, store };
}

function mockMeta(handler: (fields: string) => Response) {
  const calls: { url: string; fields: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const fields = (init.body as URLSearchParams).get('subscribed_fields') || '';
      calls.push({ url, fields });
      return handler(fields);
    })
  );
  return calls;
}

const permissionError = () =>
  Response.json(
    {
      error: {
        code: 200,
        message:
          '(#200) To subscribe to the messages field, one of these permissions is needed: pages_messaging.',
      },
    },
    { status: 403 }
  );

afterEach(() => vi.unstubAllGlobals());

describe('webhook subscription', () => {
  it('subscribes the Facebook Page through feed when Messenger permission is missing', async () => {
    const { account, store } = setup();
    const calls = mockMeta((fields) =>
      fields === 'feed' ? Response.json({ success: true }) : permissionError()
    );
    await subscribeAccountWebhook(store, 'account');
    expect(calls).toEqual([
      {
        url: 'https://graph.facebook.com/v23.0/page/subscribed_apps',
        fields: 'messages,messaging_postbacks,feed',
      },
      {
        url: 'https://graph.facebook.com/v23.0/page/subscribed_apps',
        fields: 'feed',
      },
    ]);
    expect(account.webhookStatus).toBe('subscribed');
    expect(account.webhookError).toBeNull();
  });

  it('keeps the error when the fallback subscription also fails', async () => {
    const { account, store } = setup();
    mockMeta((fields) =>
      fields === 'feed'
        ? Response.json({ error: { message: 'Feed denied' } }, { status: 403 })
        : permissionError()
    );
    await subscribeAccountWebhook(store, 'account');
    expect(account.webhookStatus).toBe('failed');
    expect(account.webhookError).toBe('Feed denied');
  });

  it('does not retry unrelated errors', async () => {
    const { account, store } = setup();
    const calls = mockMeta(() =>
      Response.json({ error: { code: 190, message: 'Invalid token' } }, { status: 400 })
    );
    await subscribeAccountWebhook(store, 'account');
    expect(calls).toHaveLength(1);
    expect(account.webhookStatus).toBe('failed');
  });

  it('subscribes Instagram Login accounts directly', async () => {
    const { account, store } = setup('instagram');
    const calls = mockMeta(() => Response.json({ success: true }));
    await subscribeAccountWebhook(store, 'account');
    expect(calls).toEqual([
      {
        url: 'https://graph.instagram.com/v23.0/ig/subscribed_apps',
        fields: 'comments,live_comments,messages',
      },
    ]);
    expect(account.webhookStatus).toBe('subscribed');
  });
});
