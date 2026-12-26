import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CrumbLabel } from '@/components/ig/breadcrumb';
import { Notice, PageHead } from '@/components/ig/shell';
import { messagesOf, notesOf } from '@/lib/ig/inbox';
import { getStore } from '@/lib/ig/store';
import { canReplyInbox } from '@/lib/ig/workspace';

import {
  assignConversationAction,
  labelConversationAction,
  noteConversationAction,
  replyConversationAction,
} from '../../../actions';
import { formatSaoPaulo, requirePanel } from '../../../server';

export default async function ConversaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { operator, workspace } = await requirePanel();
  const snapshot = getStore().read((db) => {
    const conversation =
      db.conversations.find(
        (item) => item.id === id && item.workspaceId === workspace.id
      ) ?? null;
    const person = conversation
      ? db.contacts.find((item) => item.id === conversation.contactId) ?? null
      : null;
    return {
      conversation,
      person,
      messages: conversation ? messagesOf(db, conversation.id) : [],
      notes: conversation ? notesOf(db, conversation.id) : [],
      canReply: canReplyInbox(db, operator, workspace.id),
    };
  });
  if (!snapshot.conversation || !snapshot.person) notFound();
  const conversation = snapshot.conversation;
  const windowOpen =
    !conversation.windowExpiresAt ||
    conversation.windowExpiresAt >= new Date().toISOString();

  return (
    <div className="space-y-6">
      <CrumbLabel
        label={`@${snapshot.person.username || snapshot.person.igsid}`}
      />
      <PageHead
        title={`@${snapshot.person.username || snapshot.person.igsid}`}
        text={
          windowOpen
            ? `Janela de 24 horas aberta até ${
                conversation.windowExpiresAt
                  ? formatSaoPaulo(conversation.windowExpiresAt)
                  : '—'
              }.`
            : 'Janela de 24 horas fechada. O Instagram só aceita resposta dentro dela.'
        }
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      <p className="text-sm">
        <Link href="/conversas" className="text-[#0F766E] underline-offset-2 hover:underline">
          Voltar
        </Link>
        {' · '}
        <Link
          href={`/pessoas/${snapshot.person.id}`}
          className="text-[#0F766E] underline-offset-2 hover:underline"
        >
          Ficha da pessoa
        </Link>
        {conversation.labels.length
          ? ` · ${conversation.labels.join(', ')}`
          : ''}
      </p>
      <ol className="space-y-2">
        {snapshot.messages.map((message) => (
          <li
            key={message.id}
            className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 text-sm"
          >
            <p className="font-medium">
              {message.direction === 'in' ? 'Recebida' : 'Enviada'}
            </p>
            <p className="mt-1">{message.text}</p>
            <p className="mt-1 text-xs text-[#4B5563]">
              {formatSaoPaulo(message.createdAt)}
            </p>
          </li>
        ))}
      </ol>
      {snapshot.canReply ? (
      <>
      <form action={replyConversationAction} className="space-y-2">
        <input type="hidden" name="conversationId" value={conversation.id} />
        <label className="block text-sm">
          Responder
          <textarea name="text" required rows={3} className="ui-field" />
        </label>
        <button className="ui-btn" disabled={!windowOpen}>
          Enviar
        </button>
      </form>
      <div className="grid gap-3 md:grid-cols-3">
        <form action={assignConversationAction}>
          <input type="hidden" name="conversationId" value={conversation.id} />
          <button className="ui-btn">Atribuir a mim</button>
        </form>
        <form action={noteConversationAction} className="space-y-2">
          <input type="hidden" name="conversationId" value={conversation.id} />
          <input name="body" placeholder="Nota interna" className="ui-field" />
          <button className="ui-btn">Salvar nota</button>
        </form>
        <form action={labelConversationAction} className="space-y-2">
          <input type="hidden" name="conversationId" value={conversation.id} />
          <input name="label" placeholder="Etiqueta" className="ui-field" />
          <button className="ui-btn">Etiquetar</button>
        </form>
      </div>
      </>
      ) : (
        <p className="text-sm text-[#4B5563]">
          Leitura acompanha a conversa. Responder, atribuir, notar e etiquetar
          ficam com atendente, gestor ou dono.
        </p>
      )}
      {snapshot.notes.length ? (
        <ul className="space-y-2 text-sm">
          {snapshot.notes.map((note) => (
            <li key={note.id} className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-3">
              {note.body}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
