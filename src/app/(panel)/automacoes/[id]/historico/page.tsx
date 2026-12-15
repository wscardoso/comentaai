import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { formatSaoPaulo, requirePanel } from '../../../../server';

const OUTCOME: Record<string, string> = {
  sent: 'Direct enviado',
  gate: 'Confirmação pedida',
  skipped: 'Ignorado',
  failed: 'Falhou',
};

export default async function HistoricoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aviso?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { operator, settings } = await requirePanel();
  const snapshot = getStore().read((db) => ({
    automation:
      db.automations.find(
        (item) => item.id === id && item.operatorId === operator.id
      ) ?? null,
    events: db.events
      .filter(
        (item) => item.automationId === id && item.operatorId === operator.id
      )
      .slice()
      .reverse(),
  }));
  if (!snapshot.automation) notFound();

  return (
    <div>
      <PageHead title="Histórico" text={snapshot.automation.name} />
      <Notice aviso={query.aviso} />
      {settings.baselineReached > 0 ? (
        <p className="mb-4 text-sm leading-6 text-[#5e564c]">
          Disparos, DMs e cliques do card incluem o histórico de demonstração. A
          lista abaixo são os comentários que este painel processou.
        </p>
      ) : null}
      {snapshot.events.length === 0 ? (
        <p className="text-sm text-[#5e564c]">
          Nenhum comentário processado ainda.{' '}
          <Link href="/" className="underline">
            Simular um comentário
          </Link>
        </p>
      ) : (
        <ul className="space-y-3">
          {snapshot.events.map((event) => (
            <li
              key={event.id}
              className="rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  @{event.username} · {event.text}
                </p>
                <p className="text-xs text-[#6f675c]">
                  {formatSaoPaulo(event.createdAt)} · horário de Brasília
                </p>
              </div>
              <p className="mt-1 text-sm text-[#5e564c]">
                {OUTCOME[event.outcome] ?? event.outcome}
                {event.reason ? ` · ${event.reason}` : ''}
              </p>
              {event.dmBody ? (
                <p className="mt-3 text-sm whitespace-pre-wrap">
                  {event.dmBody}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
