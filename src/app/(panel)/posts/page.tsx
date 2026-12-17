import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { createPost, deletePost, publishDue, publishPost } from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

const STATUS: Record<string, string> = {
  scheduled: 'Agendado',
  published: 'Publicado',
  failed: 'Falhou',
};

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const query = await searchParams;
  const { settings } = await requirePanel();
  const posts = getStore()
    .read((db) => db.posts)
    .filter((item) => item.accountId === settings.id)
    .slice()
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  return (
    <div>
      <PageHead
        title="Programar posts"
        text={
          settings.sandbox
            ? 'No modo demonstração, publicar marca o post como publicado aqui. A Meta não recebe nada.'
            : 'Com as credenciais salvas, Publicar agora cria o container e chama media_publish. A API aceita 50 publicações em 24 horas.'
        }
      />
      <Notice erro={query.erro} />
      <form action={publishDue} className="mb-4">
        <button className="rounded-full border border-[#1c1915] px-4 py-2 text-sm">
          Publicar vencidos
        </button>
      </form>
      <ul className="space-y-3">
        {posts.map((post) => (
          <li
            key={post.id}
            className="rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">{STATUS[post.status]}</p>
              <p className="text-xs text-[#6f675c]">
                {formatSaoPaulo(post.scheduledAt)} · horário de Brasília
              </p>
            </div>
            <p className="mt-2 text-sm whitespace-pre-wrap">{post.caption}</p>
            <p className="mt-1 text-xs text-[#6f675c]">
              {post.mediaKind === 'carousel'
                ? 'Carrossel'
                : post.mediaKind === 'reel'
                  ? 'Reel'
                  : post.mediaKind === 'story'
                    ? 'Story'
                    : 'Imagem'}
              {post.imageUrl || post.videoUrl
                ? ` · ${(post.imageUrl || post.videoUrl).slice(0, 64)}`
                : ''}
            </p>
            {post.error ? (
              <p className="mt-2 text-sm text-[#8a3b2b]">{post.error}</p>
            ) : null}
            {post.mediaId ? (
              <p className="mt-1 text-xs text-[#5e564c]">
                Mídia {post.mediaId}
              </p>
            ) : null}
            <div className="mt-3 flex gap-3 text-sm">
              {post.status !== 'published' ? (
                <form action={publishPost}>
                  <input type="hidden" name="id" value={post.id} />
                  <button className="underline-offset-2 hover:underline">
                    Publicar agora
                  </button>
                </form>
              ) : null}
              <form action={deletePost}>
                <input type="hidden" name="id" value={post.id} />
                <button className="text-[#8a3b2b] underline-offset-2 hover:underline">
                  {post.status === 'published' ? 'Remover da lista' : 'Apagar'}
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
      <form action={createPost} className="mt-8 max-w-2xl space-y-3">
        <h3 className="text-lg">Novo agendamento</h3>
        <label className="block text-sm">
          Legenda
          <textarea
            name="caption"
            required
            rows={3}
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <label className="block text-sm">
          Formato
          <select
            name="mediaKind"
            defaultValue="image"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          >
            <option value="image">Imagem</option>
            <option value="carousel">Carrossel</option>
            <option value="reel">Reel</option>
            <option value="story">Story</option>
          </select>
        </label>
        <label className="block text-sm">
          URL da imagem
          <input
            name="imageUrl"
            type="url"
            placeholder="https://"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <label className="block text-sm">
          Mais imagens do carrossel (uma por linha)
          <textarea
            name="imageUrls"
            rows={2}
            placeholder="https://"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <label className="block text-sm">
          URL do vídeo (Reel ou story)
          <input
            name="videoUrl"
            type="url"
            placeholder="https://"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <label className="block text-sm">
          Quando (horário de Brasília)
          <input
            name="scheduledAt"
            type="datetime-local"
            required
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
          Agendar
        </button>
      </form>
    </div>
  );
}
