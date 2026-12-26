import Link from 'next/link';

import { Notice, PageHead } from '@/components/ig/shell';
import { conversationsInWorkspace } from '@/lib/ig/inbox';
import { getStore } from '@/lib/ig/store';
import { canReplyInbox } from '@/lib/ig/workspace';

import { simulateDirectAction } from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

export default async function ConversasPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator, workspace, settings } = await requirePanel();
  const snapshot = getStore().read((db) => ({
    conversations: conversationsInWorkspace(db, workspace.id),
    canReply: canReplyInbox(db, operator, workspace.id),
  }));
  const conversations = snapshot.conversations;

  return (
    <div className="space-y-6">
      <PageHead
        title="Conversas"
        text="Directs do Instagram ligados à pessoa. A janela de 24 horas aparece na conversa."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {settings.sandbox && snapshot.canReply ? (
        <form
          action={simulateDirectAction}
          className="grid gap-3 rounded-lg border border-[#E5E7EB] bg-white p-4 md:grid-cols-[1fr_2fr_auto] md:items-end"
        >
          <label className="text-sm">
            Usuário
            <input name="username" defaultValue="maria" className="ui-field" />
          </label>
          <label className="text-sm">
            Mensagem recebida
            <input name="text" required className="ui-field" />
          </label>
          <button className="ui-btn">Simular direct</button>
        </form>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Pessoa</th>
              <th className="px-4 py-3 font-medium">Prévia</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Última mensagem</th>
            </tr>
          </thead>
          <tbody>
            {conversations.map((item) => (
              <tr key={item.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">
                  <Link
                    href={`/conversas/${item.id}`}
                    className="font-medium text-[#0F766E] underline-offset-2 hover:underline"
                  >
                    @{item.username || 'pessoa'}
                  </Link>
                </td>
                <td className="px-4 py-3">{item.preview}</td>
                <td className="px-4 py-3">
                  {item.status === 'open' ? 'Aberta' : 'Fechada'}
                </td>
                <td className="px-4 py-3">{formatSaoPaulo(item.lastMessageAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {conversations.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4B5563]">
            Nenhuma conversa neste workspace.
          </p>
        ) : null}
      </div>
    </div>
  );
}
