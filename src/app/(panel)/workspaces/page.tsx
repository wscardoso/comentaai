import { redirect } from 'next/navigation';

import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';
import {
  canOpenOrchestration,
  installationMetrics,
  instagramLabel,
  statusLabel,
  whatsappLabel,
  workspaceRows,
} from '@/lib/ig/workspace';

import {
  createClientWorkspace,
  openWorkspace,
  updateWorkspaceName,
} from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

function rangeOf(period: string, from?: string, to?: string) {
  const end = new Date();
  const start = new Date(end);
  if (period === 'custom' && from && to) {
    return {
      from: new Date(`${from}T00:00:00-03:00`).toISOString(),
      to: new Date(`${to}T23:59:59-03:00`).toISOString(),
    };
  }
  start.setDate(end.getDate() - (period === '30' ? 30 : 7));
  return { from: start.toISOString(), to: end.toISOString() };
}

export default async function WorkspacesPage({
  searchParams,
}: {
  searchParams: Promise<{
    erro?: string;
    aviso?: string;
    periodo?: string;
    de?: string;
    ate?: string;
    q?: string;
  }>;
}) {
  const query = await searchParams;
  const { operator } = await requirePanel();
  if (!canOpenOrchestration(operator)) redirect('/');

  const period = query.periodo === '30' || query.periodo === 'custom' ? query.periodo : '7';
  const range = rangeOf(period, query.de, query.ate);
  const snapshot = getStore().read((db) => ({
    metrics: installationMetrics(db, range),
    rows: workspaceRows(db, { ...range, search: query.q }),
  }));

  const metrics = [
    ['Workspaces ativos', snapshot.metrics.activeWorkspaces],
    ['Membros', snapshot.metrics.members],
    ['Pessoas', snapshot.metrics.people],
    ['Lançamentos ativos', snapshot.metrics.activeLaunches],
    ['Conversas abertas', snapshot.metrics.openConversations],
    ['Comentários', snapshot.metrics.comments],
    ['Directs', snapshot.metrics.dms],
    ['Cliques', snapshot.metrics.clicks],
    ['Entradas em grupo', snapshot.metrics.groupEntries],
    ['Instagram ligado', snapshot.metrics.instagramConnected],
    ['WhatsApp ligado', snapshot.metrics.whatsappConnected],
    ['Demonstração', snapshot.metrics.demoAccounts],
    ['Sem token', snapshot.metrics.accountsWithoutToken],
    [
      'Última atividade',
      snapshot.metrics.lastActivity
        ? formatSaoPaulo(snapshot.metrics.lastActivity)
        : '—',
    ],
  ] as const;

  return (
    <div className="space-y-6">
      <PageHead
        title="Workspaces"
        text="Orquestração da instalação. Cada cliente fica isolado. Abra um workspace para operar a conta Instagram dele."
      />
      <Notice erro={query.erro} aviso={query.aviso} />

      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">
          Período
          <select
            name="periodo"
            defaultValue={period}
            className="ui-field min-w-36"
          >
            <option value="7">7 dias</option>
            <option value="30">30 dias</option>
            <option value="custom">Período livre</option>
          </select>
        </label>
        <label className="text-sm">
          De
          <input
            type="date"
            name="de"
            defaultValue={query.de}
            className="ui-field"
          />
        </label>
        <label className="text-sm">
          Até
          <input
            type="date"
            name="ate"
            defaultValue={query.ate}
            className="ui-field"
          />
        </label>
        <label className="text-sm">
          Buscar cliente
          <input
            name="q"
            defaultValue={query.q}
            placeholder="Nome, dono ou Instagram"
            className="ui-field min-w-56"
          />
        </label>
        <button className="ui-btn">Filtrar</button>
      </form>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {metrics.map(([label, value]) => (
          <article
            key={label}
            className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-4"
          >
            <p className="text-sm text-[#4B5563]">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
          </article>
        ))}
      </section>

      <form
        action={createClientWorkspace}
        className="ui-card grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end"
      >
        <label className="text-sm">
          Novo cliente
          <input name="name" required className="ui-field" />
        </label>
        <label className="text-sm">
          E-mail do dono
          <input
            name="ownerEmail"
            type="email"
            placeholder={operator.email}
            className="ui-field"
          />
        </label>
        <button className="ui-btn">Criar workspace</button>
      </form>

      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Cliente</th>
              <th className="px-4 py-3 font-medium">Dono</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Instagram</th>
              <th className="px-4 py-3 font-medium">WhatsApp</th>
              <th className="px-4 py-3 font-medium">Membros</th>
              <th className="px-4 py-3 font-medium">Pessoas</th>
              <th className="px-4 py-3 font-medium">Lançamentos</th>
              <th className="px-4 py-3 font-medium">Conversas</th>
              <th className="px-4 py-3 font-medium">Comentários</th>
              <th className="px-4 py-3 font-medium">Cliques</th>
              <th className="px-4 py-3 font-medium">Entradas</th>
              <th className="px-4 py-3 font-medium">Última atividade</th>
              <th className="px-4 py-3 font-medium">Abrir</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.rows.map((row) => (
              <tr key={row.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3 font-medium">
                  {row.name}
                  <details className="mt-2 font-normal">
                    <summary className="cursor-pointer text-sm text-[#0F766E]">
                      Renomear
                    </summary>
                    <form
                      action={updateWorkspaceName}
                      className="mt-2 flex min-w-56 flex-col gap-2"
                    >
                      <input type="hidden" name="workspaceId" value={row.id} />
                      <input type="hidden" name="returnTo" value="workspaces" />
                      <label className="text-sm">
                        Nome do workspace
                        <input
                          name="name"
                          required
                          minLength={2}
                          maxLength={80}
                          defaultValue={row.name}
                          className="ui-field w-full"
                        />
                      </label>
                      <button className="ui-btn">Salvar nome</button>
                    </form>
                  </details>
                </td>
                <td className="px-4 py-3">{row.ownerName}</td>
                <td className="px-4 py-3">{statusLabel(row.status)}</td>
                <td className="px-4 py-3">{instagramLabel(row.instagram)}</td>
                <td className="px-4 py-3">
                  {whatsappLabel(row.whatsapp)}
                  {row.whatsappAlert ? ' · sessão caída' : ''}
                </td>
                <td className="px-4 py-3 tabular-nums">{row.members}</td>
                <td className="px-4 py-3 tabular-nums">{row.people}</td>
                <td className="px-4 py-3 tabular-nums">{row.activeLaunches}</td>
                <td className="px-4 py-3 tabular-nums">{row.openConversations}</td>
                <td className="px-4 py-3 tabular-nums">{row.comments}</td>
                <td className="px-4 py-3 tabular-nums">{row.clicks}</td>
                <td className="px-4 py-3 tabular-nums">{row.groupEntries}</td>
                <td className="px-4 py-3">
                  {row.lastActivity ? formatSaoPaulo(row.lastActivity) : '—'}
                </td>
                <td className="px-4 py-3">
                  <form action={openWorkspace}>
                    <input type="hidden" name="workspaceId" value={row.id} />
                    <button className="text-sm text-[#0F766E] underline-offset-2 hover:underline">
                      Abrir
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {snapshot.rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4B5563]">
            Nenhum workspace combina com essa busca.
          </p>
        ) : null}
      </div>
    </div>
  );
}
