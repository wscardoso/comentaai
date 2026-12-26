import { NextResponse } from 'next/server';

import { currentOperator, requestOrigin } from '@/app/server';
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  saveMedia,
} from '@/lib/ig/media';
import { getStore } from '@/lib/ig/store';
import { canReplyInbox, canAccessWorkspace } from '@/lib/ig/workspace';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const operator = await currentOperator();
  if (!operator) {
    return NextResponse.json({ error: 'Entre no painel novamente' }, { status: 401 });
  }
  const origin = request.headers.get('origin');
  if (origin) {
    let sameHost = false;
    try {
      const host = request.headers.get('host');
      sameHost = new URL(origin).host === host;
    } catch {
      sameHost = false;
    }
    if (!sameHost) {
      return NextResponse.json({ error: 'Origem inválida' }, { status: 403 });
    }
  }

  const url = new URL(request.url);
  const workspaceId = url.searchParams.get('workspace') || '';
  const kind = url.searchParams.get('kind');
  if (kind !== 'image' && kind !== 'video') {
    return NextResponse.json({ error: 'Tipo de mídia inválido' }, { status: 400 });
  }
  const allowed = getStore().read(
    (db) =>
      canAccessWorkspace(db, operator, workspaceId) &&
      canReplyInbox(db, operator, workspaceId)
  );
  if (!allowed) {
    return NextResponse.json({ error: 'Sem permissão para enviar mídia' }, { status: 403 });
  }

  const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  const length = Number(request.headers.get('content-length') || 0);
  if (length > limit) {
    return NextResponse.json(
      { error: kind === 'image' ? 'A imagem deve ter no máximo 8 MB' : 'O vídeo deve ter no máximo 100 MB' },
      { status: 413 }
    );
  }

  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error('Arquivo vazio');
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return NextResponse.json({ error: 'Arquivo muito grande' }, { status: 413 });
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    const name = await saveMedia(new File([bytes], 'upload'), kind);
    return NextResponse.json({
      url: `${await requestOrigin()}/api/media/${name}`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao enviar arquivo' },
      { status: 400 }
    );
  }
}
