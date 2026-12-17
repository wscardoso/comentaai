'use client';

import { useEffect, useState } from 'react';

type MediaItem = {
  id: string;
  caption: string;
  mediaType: string;
  permalink: string;
  timestamp: string;
  thumbnailUrl: string;
};

const field =
  'mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#b85c38]';

export function PostIdField({
  defaultValue = '',
  canList,
}: {
  defaultValue?: string;
  canList: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canList) return;
    let cancelled = false;
    setStatus('loading');
    fetch('/api/ig/media')
      .then(async (response) => {
        const json = (await response.json()) as {
          media?: MediaItem[];
          error?: string;
          reason?: string;
        };
        if (cancelled) return;
        if (!response.ok) {
          setError(json.error || 'Não foi possível listar as publicações');
          setStatus('error');
          return;
        }
        setMedia(json.media || []);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setError('Não foi possível listar as publicações');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [canList]);

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        Id da publicação
        <input
          name="postId"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="obrigatório em Um post"
          className={field}
        />
      </label>
      {canList ? (
        <div className="rounded-xl border border-[#e4dccf] bg-[#fffdf8] p-3">
          <p className="text-xs text-[#6f675c]">
            Publicações da conta ligada. Escolha uma ou continue colando o id.
          </p>
          {status === 'loading' ? (
            <p className="mt-2 text-sm text-[#5e564c]">Carregando…</p>
          ) : null}
          {status === 'error' ? (
            <p className="mt-2 text-sm text-[#8a3b2b]">{error}</p>
          ) : null}
          {status === 'ready' && media.length === 0 ? (
            <p className="mt-2 text-sm text-[#5e564c]">
              Nenhuma publicação recente veio da Meta.
            </p>
          ) : null}
          {media.length > 0 ? (
            <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto">
              {media.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setValue(item.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                      value === item.id
                        ? 'border-[#1c1915] bg-[#1c1915]/5'
                        : 'border-[#e4dccf] hover:bg-white'
                    }`}
                  >
                    <span className="block font-medium">
                      {item.mediaType || 'Mídia'} · {item.id}
                    </span>
                    <span className="mt-1 block truncate text-[#5e564c]">
                      {item.caption || 'Sem legenda'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
