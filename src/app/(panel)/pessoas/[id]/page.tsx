import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CrumbLabel } from '@/components/ig/breadcrumb';
import { PageHead } from '@/components/ig/shell';
import { timelineOf } from '@/lib/ig/contact';
import { getStore } from '@/lib/ig/store';

import { formatSaoPaulo, requirePanel } from '../../../server';

const KIND: Record<string, string> = {
  comment: 'Comentário',
  dm: 'Direct',
  gate: 'Confirmação de seguidor',
  agent: 'Resposta do agente',
  click: 'Clique no link',
  skip: 'Ignorado',
  join: 'Entrada no grupo',
  leave: 'Saída do grupo',
};

export default async function PessoaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { workspace } = await requirePanel();
  const snapshot = getStore().read((db) => {
    const person =
      db.contacts.find(
        (item) => item.id === id && item.workspaceId === workspace.id
      ) ?? null;
    return {
      person,
      timeline: person ? timelineOf(db, person.id) : [],
    };
  });
  if (!snapshot.person) notFound();

  return (
    <div className="space-y-6">
      <CrumbLabel
        label={`@${snapshot.person.username || snapshot.person.igsid}`}
      />
      <PageHead
        title={`@${snapshot.person.username || snapshot.person.igsid}`}
        text="Linha do tempo desta pessoa no workspace. O mesmo evento aparece no histórico da automação."
      />
      <p className="text-sm">
        <Link href="/pessoas" className="text-[#0F766E] underline-offset-2 hover:underline">
          Voltar para Pessoas
        </Link>
      </p>
      <ol className="space-y-3">
        {snapshot.timeline.map((item) => (
          <li
            key={item.id}
            className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-3"
          >
            <p className="text-sm font-medium">{KIND[item.kind] || item.kind}</p>
            <p className="mt-1 text-sm text-[#4B5563]">{item.text}</p>
            <p className="mt-2 text-xs text-[#4B5563]">
              {formatSaoPaulo(item.createdAt)}
              {item.automationId ? (
                <>
                  {' · '}
                  <Link
                    href={`/automacoes/${item.automationId}/historico`}
                    className="underline-offset-2 hover:underline"
                  >
                    Histórico da automação
                  </Link>
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
