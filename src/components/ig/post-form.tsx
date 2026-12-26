'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';

const field =
  'mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]';

export type PostAccount = {
  id: string;
  label: string;
  needsPermission: boolean;
};

function Submit({ uploading }: { uploading: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending || uploading}
      className="rounded-full bg-[#0F766E] px-5 py-2 text-sm text-white disabled:opacity-60"
    >
      {uploading ? 'Enviando mídia…' : pending ? 'Agendando…' : 'Agendar'}
    </button>
  );
}

export function PostForm({
  action,
  accounts,
  currentAccountId,
  workspaceId,
}: {
  action: (formData: FormData) => void | Promise<void>;
  accounts: PostAccount[];
  currentAccountId: string;
  workspaceId: string;
}) {
  const [selected, setSelected] = useState<string[]>(
    accounts.some((item) => item.id === currentAccountId) ? [currentAccountId] : []
  );
  const [kind, setKind] = useState('image');
  const [imageUrl, setImageUrl] = useState('');
  const [extra, setExtra] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [uploaded, setUploaded] = useState<string[]>([]);

  async function upload(files: FileList | null, type: 'image' | 'video') {
    if (!files?.length) return;
    setUploading(true);
    setError('');
    const urls: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const limit = type === 'image' ? 8 * 1024 * 1024 : 100 * 1024 * 1024;
        if (file.size > limit) {
          throw new Error(
            type === 'image'
              ? 'A imagem deve ter no máximo 8 MB'
              : 'O vídeo deve ter no máximo 100 MB'
          );
        }
        const query = new URLSearchParams({ workspace: workspaceId, kind: type });
        const response = await fetch(`/api/media/upload?${query}`, {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        const result = (await response.json().catch(() => ({}))) as {
          url?: string;
          error?: string;
        };
        if (!response.ok || !result.url) {
          throw new Error(result.error || 'Falha ao enviar arquivo');
        }
        urls.push(result.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar arquivo');
    } finally {
      if (urls.length) {
        if (type === 'video') {
          setVideoUrl(urls[0]!);
          if (kind === 'story') setImageUrl('');
        } else if (kind === 'carousel') {
          const all = [
            imageUrl,
            ...extra.split('\n'),
            ...urls,
          ]
            .map((item) => item.trim())
            .filter(Boolean);
          setImageUrl(all[0] || '');
          setExtra(all.slice(1).join('\n'));
        } else {
          setImageUrl(urls[0]!);
          if (kind === 'story') setVideoUrl('');
        }
        setUploaded((previous) => [...previous, ...urls]);
      }
      setUploading(false);
    }
  }

  const showImage = kind !== 'reel';
  const showVideo = kind === 'reel' || kind === 'story';

  return (
    <form
      action={action}
      className="mt-8 max-w-2xl space-y-3"
      onSubmit={(event) => {
        if (uploading) event.preventDefault();
      }}
    >
      <h3 className="text-lg">Novo agendamento</h3>
      <input type="hidden" name="multiple" value="1" />
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <fieldset className="rounded-xl border border-[#E5E7EB] bg-white p-4">
        <legend className="px-1 text-sm font-medium">Publicar nas contas</legend>
        <div className="mb-3 flex gap-4 text-sm">
          <button
            type="button"
            className="text-[#0F766E] underline"
            onClick={() => setSelected(accounts.map((item) => item.id))}
          >
            Selecionar todas
          </button>
          <button
            type="button"
            className="text-[#4B5563] underline"
            onClick={() => setSelected([])}
          >
            Limpar seleção
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {accounts.map((account) => (
            <label key={account.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="accountIds"
                value={account.id}
                checked={selected.includes(account.id)}
                onChange={(event) =>
                  setSelected((previous) =>
                    event.target.checked
                      ? [...previous, account.id]
                      : previous.filter((id) => id !== account.id)
                  )
                }
                className="mt-1"
              />
              <span className="min-w-0 break-words">
                {account.label}
                {account.needsPermission ? (
                  <span className="block text-xs text-[#B45309]">
                    Reconecte para autorizar publicações
                  </span>
                ) : null}
              </span>
            </label>
          ))}
        </div>
        {accounts.some(
          (account) => account.needsPermission && selected.includes(account.id)
        ) ? (
          <p className="mt-3 text-xs text-[#4B5563]">
            <Link href="/conta" className="text-[#0F766E] underline">
              Reconectar contas do Instagram
            </Link>{' '}
            para conceder a permissão de publicação.
          </p>
        ) : null}
      </fieldset>
      <label className="block text-sm">
        Legenda
        <textarea
          name="caption"
          required={kind !== 'story'}
          rows={3}
          className={field}
        />
      </label>
      <label className="block text-sm">
        Formato
        <select
          name="mediaKind"
          value={kind}
          disabled={uploading}
          onChange={(event) => setKind(event.target.value)}
          className={field}
        >
          <option value="image">Imagem</option>
          <option value="carousel">Carrossel</option>
          <option value="reel">Reel</option>
          <option value="story">Story</option>
        </select>
      </label>
      {showImage ? (
        <>
          <label className="block text-sm">
            {kind === 'carousel' ? 'Enviar imagens do computador' : 'Enviar imagem do computador'}
            <input
              type="file"
              accept="image/jpeg"
              multiple={kind === 'carousel'}
              disabled={uploading}
              className={`${field} file:mr-3`}
              onChange={(event) => {
                void upload(event.target.files, 'image');
                event.target.value = '';
              }}
            />
            <span className="mt-1 block text-xs text-[#4B5563]">
              JPEG de até 8 MB por imagem.
            </span>
          </label>
          <label className="block text-sm">
            URL da imagem
            <input
              name="imageUrl"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="https://"
              className={field}
            />
          </label>
        </>
      ) : null}
      {kind === 'carousel' ? (
        <label className="block text-sm">
          Mais imagens do carrossel (uma por linha)
          <textarea
            name="imageUrls"
            rows={3}
            value={extra}
            onChange={(event) => setExtra(event.target.value)}
            placeholder="https://"
            className={field}
          />
        </label>
      ) : null}
      {showVideo ? (
        <>
          <label className="block text-sm">
            Enviar vídeo do computador
            <input
              type="file"
              accept="video/mp4,video/quicktime"
              disabled={uploading}
              className={field}
              onChange={(event) => {
                void upload(event.target.files, 'video');
                event.target.value = '';
              }}
            />
            <span className="mt-1 block text-xs text-[#4B5563]">
              MP4 ou MOV de até 100 MB.
            </span>
          </label>
          <label className="block text-sm">
            URL do vídeo (Reel ou story)
            <input
              name="videoUrl"
              type="url"
              value={videoUrl}
              onChange={(event) => setVideoUrl(event.target.value)}
              placeholder="https://"
              className={field}
            />
          </label>
        </>
      ) : null}
      {uploading ? (
        <p role="status" className="text-sm text-[#4B5563]">
          Enviando mídia…
        </p>
      ) : uploaded.length ? (
        <p role="status" className="text-sm text-[#047857]">
          Mídia enviada.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      <label className="block text-sm">
        Quando (horário de Brasília)
        <input name="scheduledAt" type="datetime-local" required className={field} />
      </label>
      <Submit uploading={uploading} />
    </form>
  );
}
