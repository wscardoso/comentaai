import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

export function mediaDir(): string {
  return path.join(
    process.env.IG_DATA_DIR || path.join(process.cwd(), 'data', 'ig'),
    'media'
  );
}

export function mediaType(name: string): string | null {
  const match = /^[a-f0-9]{64}\.(jpg|mp4|mov)$/.exec(name);
  return match ? TYPES[match[1]!]! : null;
}

export function mediaPath(name: string, dir = mediaDir()): string | null {
  return mediaType(name) ? path.join(dir, name) : null;
}

function detect(bytes: Buffer): 'jpg' | 'mp4' | 'mov' | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'jpg';
  }
  if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp') {
    return bytes.toString('ascii', 8, 12) === 'qt  ' ? 'mov' : 'mp4';
  }
  return null;
}

export async function saveMedia(
  file: File,
  kind: 'image' | 'video',
  dir = mediaDir()
): Promise<string> {
  const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size > limit) {
    throw new Error(
      kind === 'image'
        ? 'A imagem deve ter no máximo 8 MB'
        : 'O vídeo deve ter no máximo 100 MB'
    );
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = detect(bytes);
  if (
    !extension ||
    (kind === 'image' ? extension !== 'jpg' : extension === 'jpg')
  ) {
    throw new Error(
      kind === 'image'
        ? 'Envie uma imagem JPEG, formato aceito pelo Instagram'
        : 'Envie um vídeo MP4 ou MOV'
    );
  }
  await fs.mkdir(dir, { recursive: true });
  const name = `${crypto.randomBytes(32).toString('hex')}.${extension}`;
  await fs.writeFile(path.join(dir, name), bytes, { flag: 'wx', mode: 0o600 });
  return name;
}
