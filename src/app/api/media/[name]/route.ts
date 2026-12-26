import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { Readable } from 'node:stream';

import { mediaPath, mediaType } from '@/lib/ig/media';

export const runtime = 'nodejs';

type Context = { params: Promise<{ name: string }> };

async function serve(request: Request, context: Context, head: boolean) {
  const { name } = await context.params;
  const file = mediaPath(name);
  const type = mediaType(name);
  if (!file || !type) return new Response('Not found', { status: 404 });
  let size: number;
  try {
    size = (await fsp.stat(file)).size;
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const headers = new Headers({
    'Content-Type': type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  });
  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = request.headers.get('range');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    let valid = Boolean(match && (match[1] || match[2]));
    if (match && valid) {
      if (!match[1]) {
        const suffix = Number(match[2]);
        start = Math.max(0, size - suffix);
        valid = suffix > 0;
      } else {
        start = Number(match[1]);
        end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      }
      if (start > end || start >= size) valid = false;
    }
    if (!valid) {
      headers.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    status = 206;
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  headers.set('Content-Length', String(Math.max(0, end - start + 1)));
  if (head || size === 0) return new Response(null, { status, headers });
  const stream = fs.createReadStream(file, { start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status,
    headers,
  });
}

export async function GET(request: Request, context: Context) {
  return serve(request, context, false);
}

export async function HEAD(request: Request, context: Context) {
  return serve(request, context, true);
}
