'use client';

import Link from 'next/link';
import { useState } from 'react';

import type { Automation, Launch } from '@/lib/ig/types';

import { PostIdField } from './post-id-field';

const field =
  'mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#0F766E]';

export function AutomationForm({
  action,
  automation,
  canListPosts = false,
  launches = [],
  hasWhatsApp = false,
}: {
  action: (formData: FormData) => void | Promise<void>;
  automation?: Automation;
  canListPosts?: boolean;
  launches?: Launch[];
  hasWhatsApp?: boolean;
}) {
  const [destination, setDestination] = useState<Automation['destination']>(
    automation?.destination ?? 'instagram'
  );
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
        Destino
        <select
          name="destination"
          value={destination}
          onChange={(event) =>
            setDestination(event.target.value as Automation['destination'])
          }
          className={field}
        >
          <option value="instagram">Nutrição só no Instagram</option>
          <option value="whatsapp">WhatsApp desta conta</option>
          <option value="launch">Lançamento com link estável</option>
        </select>
      </label>
      {destination === 'launch' ? (
        <label className="block text-sm">
          Lançamento
          <select
            name="launchId"
            defaultValue={automation?.launchId ?? ''}
            className={field}
          >
            <option value="">Nenhum</option>
            {launches.map((launch) => (
              <option key={launch.id} value={launch.id}>
                {launch.name} · /g/{launch.slug}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {destination === 'whatsapp' ? (
        <div className="space-y-2">
          <label className="block text-sm">
            Mensagem inicial no WhatsApp (opcional)
            <textarea
              name="whatsappMessage"
              rows={2}
              maxLength={500}
              defaultValue={automation?.whatsappMessage ?? ''}
              placeholder="Olá! Vim pelo Instagram e gostaria de mais informações."
              className={field}
            />
          </label>
          <p className="text-xs leading-5 text-[#4B5563]">
            O direct envia o link do WhatsApp cadastrado para esta conta. A
            pessoa abre a conversa e decide se envia a mensagem.{' '}
            <Link href="/numero" className="text-[#0F766E] underline">
              {hasWhatsApp ? 'Ver WhatsApp' : 'Cadastrar WhatsApp desta conta'}
            </Link>
          </p>
        </div>
      ) : (
        <label className="block text-sm">
          Link que vai no direct
          <input
            name="linkUrl"
            type="url"
            defaultValue={automation?.linkUrl}
            placeholder="https://"
            className={field}
          />
        </label>
      )}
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
      <p className="text-xs leading-5 text-[#4B5563]">
        Use {'{usuario}'} e {'{nome}'} para o @ de quem comentou, {'{link}'}{' '}
        para o endereço com contagem de clique e {'{perguntas}'} para as
        perguntas de abertura ligadas. Sem {'{link}'}, o endereço entra no fim
        da mensagem. No tipo Agente, as perguntas saem uma a uma antes do link.{' '}
        <Link
          href="/perguntas"
          className="text-[#0F766E] underline-offset-2 hover:underline"
        >
          Editar perguntas de abertura
        </Link>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Formato do direct
          <select
            name="dmFormat"
            defaultValue={automation?.dmFormat ?? 'text'}
            className={field}
          >
            <option value="text">Texto</option>
            <option value="button">Botão com link</option>
            <option value="quick_reply">Resposta rápida</option>
            <option value="card">Card com imagem</option>
          </select>
        </label>
        <label className="block text-sm">
          Título do botão
          <input
            name="buttonTitle"
            defaultValue={automation?.buttonTitle ?? 'Abrir link'}
            maxLength={20}
            className={field}
          />
        </label>
        <label className="block text-sm">
          Título do card
          <input
            name="cardTitle"
            defaultValue={automation?.cardTitle ?? 'Seu material'}
            className={field}
          />
        </label>
        <label className="block text-sm">
          Imagem do card
          <input
            name="cardImageUrl"
            type="url"
            defaultValue={automation?.cardImageUrl ?? ''}
            placeholder="https://"
            className={field}
          />
        </label>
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
        <PostIdField
          defaultValue={automation?.postId ?? ''}
          canList={canListPosts}
        />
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
      <button className="rounded-full bg-[#0F766E] px-5 py-2 text-sm text-white">
        Salvar automação
      </button>
    </form>
  );
}
