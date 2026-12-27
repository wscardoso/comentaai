import { describe, expect, it } from 'vitest';

import { createGraphClient } from './graph';

type Call = { method: string; path: string; body?: unknown };

function setup(options: {
  statuses?: string[];
  publishErrors?: { message: string; code: number; error_subcode?: number }[];
} = {}) {
  const calls: Call[] = [];
  const statuses = [...(options.statuses ?? ['FINISHED'])];
  const errors = [...(options.publishErrors ?? [])];
  let containers = 0;
  const config = {
    loginHost: 'facebook' as const,
    graphVersion: 'v23.0',
    accessToken: 'token',
    pageId: 'page-1',
    igUserId: 'ig-1',
    sleep: async () => {},
    fetchImpl: (async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? 'GET';
      const path = url.pathname.replace('/v23.0/', '');
      calls.push({
        method,
        path,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      if (method === 'GET') {
        const status = statuses.length > 1 ? statuses.shift() : statuses[0];
        return Response.json({ status_code: status });
      }
      if (path.endsWith('/media_publish')) {
        const error = errors.shift();
        if (error) return Response.json({ error }, { status: 400 });
        return Response.json({ id: 'published-1' });
      }
      containers += 1;
      return Response.json({ id: `container-${containers}` });
    }) as typeof fetch,
  };
  return { client: createGraphClient(config), calls };
}

describe('Instagram publishing', () => {
  it('waits until the image container is ready before publishing', async () => {
    const { client, calls } = setup({
      statuses: ['IN_PROGRESS', 'IN_PROGRESS', 'FINISHED'],
    });
    await expect(
      client.publishImage('ig-1', 'https://example.com/a.jpg', 'Teste')
    ).resolves.toEqual({ mediaId: 'published-1' });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST ig-1/media',
      'GET container-1',
      'GET container-1',
      'GET container-1',
      'POST ig-1/media_publish',
    ]);
  });

  it('waits for carousel children, reels and stories', async () => {
    const carousel = setup();
    await carousel.client.publishCarousel(
      'ig-1',
      ['https://example.com/a.jpg', 'https://example.com/b.jpg'],
      'Teste'
    );
    expect(carousel.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST ig-1/media',
      'GET container-1',
      'POST ig-1/media',
      'GET container-2',
      'POST ig-1/media',
      'GET container-3',
      'POST ig-1/media_publish',
    ]);

    for (const kind of ['reel', 'story'] as const) {
      const { client, calls } = setup({ statuses: ['IN_PROGRESS', 'FINISHED'] });
      if (kind === 'reel') {
        await client.publishReel('ig-1', 'https://example.com/a.mp4', 'Teste');
      } else {
        await client.publishStory('ig-1', { videoUrl: 'https://example.com/a.mp4' });
      }
      expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
        'POST ig-1/media',
        'GET container-1',
        'GET container-1',
        'POST ig-1/media_publish',
      ]);
    }
  });

  it.each(['ERROR', 'EXPIRED'])('does not publish a container with status %s', async (status) => {
    const { client, calls } = setup({ statuses: [status] });
    await expect(
      client.publishImage('ig-1', 'https://example.com/a.jpg', 'Teste')
    ).rejects.toThrow();
    expect(calls.some((c) => c.path.endsWith('/media_publish'))).toBe(false);
  });

  it('stops waiting if the container never becomes ready', async () => {
    const { client, calls } = setup({ statuses: ['IN_PROGRESS'] });
    await expect(
      client.publishImage('ig-1', 'https://example.com/a.jpg', 'Teste')
    ).rejects.toThrow(/tempo/i);
    expect(calls.some((c) => c.path.endsWith('/media_publish'))).toBe(false);
  });

  it('retries the same container when Instagram says media is not ready', async () => {
    const { client, calls } = setup({
      publishErrors: [
        { message: 'Media ID is not available', code: 9007, error_subcode: 2207027 },
      ],
    });
    await expect(
      client.publishImage('ig-1', 'https://example.com/a.jpg', 'Teste')
    ).resolves.toEqual({ mediaId: 'published-1' });
    const publishes = calls.filter((c) => c.path.endsWith('/media_publish'));
    expect(publishes).toHaveLength(2);
    expect(publishes[1]?.body).toEqual({ creation_id: 'container-1' });
  });

  it('does not retry other publishing errors', async () => {
    const { client, calls } = setup({
      publishErrors: [{ message: 'Permission denied', code: 10 }],
    });
    await expect(
      client.publishImage('ig-1', 'https://example.com/a.jpg', 'Teste')
    ).rejects.toThrow('Permission denied');
    expect(calls.filter((c) => c.path.endsWith('/media_publish'))).toHaveLength(1);
  });
});
