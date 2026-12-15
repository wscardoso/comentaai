import type { Automation } from '@/lib/ig/types';

const field =
  'mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#b85c38]';

export function AutomationForm({
  action,
  automation,
}: {
  action: (formData: FormData) => void | Promise<void>;
  automation?: Automation;
}) {
  return (
    <form action={action} className="max-w-2xl space-y-4">
      {automation ? (
        <input type="hidden" name="id" value={automation.id} />
      ) : null}
      <label className="block text-sm">
        Nome
        <input
          name="name"
          required
          defaultValue={automation?.name}
          className={field}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Palavra-chave
          <input
            name="keyword"
            required
            defaultValue={automation?.keyword}
            placeholder="QUERO, EU QUERO"
            className={field}
          />
        </label>
        <label className="block text-sm">
          Correspondência
          <select
            name="matchMode"
            defaultValue={automation?.matchMode ?? 'contains'}
            className={field}
          >
            <option value="contains">Contém a palavra</option>
            <option value="exact">Comentário igual à palavra</option>
          </select>
        </label>
      </div>
      <label className="block text-sm">
        Link que vai no direct
        <input
          name="linkUrl"
          type="url"
          required
          defaultValue={automation?.linkUrl}
          placeholder="https://"
          className={field}
        />
      </label>
      <label className="block text-sm">
        Resposta pública
        <textarea
          name="publicReplyTemplate"
          required
          rows={3}
          defaultValue={
            automation?.publicReplyTemplate ??
            'Te respondi no direct, @{usuario}.'
          }
          className={field}
        />
      </label>
      <label className="block text-sm">
        Mensagem do direct
        <textarea
          name="dmTemplate"
          required
          rows={4}
          defaultValue={
            automation?.dmTemplate ?? 'Oi @{usuario}! Aqui está: {link}'
          }
          className={field}
        />
      </label>
      <p className="text-xs leading-5 text-[#6f675c]">
        Use {'{usuario}'} e {'{nome}'} para o @ de quem comentou, {'{link}'}{' '}
        para o endereço com contagem de clique e {'{perguntas}'} para as
        perguntas de abertura ligadas. Sem {'{link}'}, o endereço entra no fim
        da mensagem.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Alcance
          <select
            name="scope"
            defaultValue={automation?.scope ?? 'all_posts'}
            className={field}
          >
            <option value="all_posts">Todos os posts</option>
            <option value="one_post">Um post</option>
          </select>
        </label>
        <label className="block text-sm">
          Id da publicação
          <input
            name="postId"
            defaultValue={automation?.postId ?? ''}
            placeholder="obrigatório em Um post"
            className={field}
          />
        </label>
        <label className="block text-sm">
          Tipo
          <select
            name="kind"
            defaultValue={automation?.kind ?? 'post'}
            className={field}
          >
            <option value="post">Comentário no post</option>
            <option value="agent">Agente</option>
          </select>
        </label>
        <label className="block text-sm">
          Etiqueta
          <select
            name="accent"
            defaultValue={automation?.accent ?? 'default'}
            className={field}
          >
            <option value="default">Padrão</option>
            <option value="black">Black</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="followerOnly"
            defaultChecked={automation?.followerOnly ?? false}
          />
          Só seguidores
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={automation?.enabled ?? true}
          />
          Ligada
        </label>
      </div>
      <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
        Salvar automação
      </button>
    </form>
  );
}
