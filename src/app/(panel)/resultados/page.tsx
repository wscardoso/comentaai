import { PageHead, StatGrid } from '@/components/ig/shell';
import { funnelOf } from '@/lib/ig/funnel';
import { launchesInWorkspace } from '@/lib/ig/launch';
import { panelStats } from '@/lib/ig/stats';
import { getStore } from '@/lib/ig/store';

import { requirePanel } from '../../server';

export default async function ResultadosPage({
  searchParams,
}: {
  searchParams: Promise<{ lancamento?: string }>;
}) {
  const query = await searchParams;
  const { settings, workspace } = await requirePanel();
  const snapshot = getStore().read((db) => {
    const launches = launchesInWorkspace(db, workspace.id);
    const launchId =
      query.lancamento &&
      launches.some((item) => item.id === query.lancamento)
        ? query.lancamento
        : undefined;
    return {
      stats: panelStats(db, settings.id),
      automations: db.automations.filter(
        (item) => item.accountId === settings.id
      ),
      launches,
      launchId,
      funnel: funnelOf(db, { workspaceId: workspace.id, launchId }),
    };
  });

  const steps = [
    ['Comentários', snapshot.funnel.comments],
    ['Directs', snapshot.funnel.dms],
    ['Respostas', snapshot.funnel.replies],
    ['Cliques', snapshot.funnel.clicks],
    ['Entradas em grupo', snapshot.funnel.entries],
  ] as const;

  return (
    <div className="space-y-6">
      <PageHead
        title="Resultados"
        text="O funil usa os mesmos eventos do histórico e da ficha da pessoa. A nutrição só no Instagram continua com os contadores abaixo."
      />
      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">
          Lançamento
          <select
            name="lancamento"
            defaultValue={snapshot.launchId ?? ''}
            className="ui-field min-w-56"
          >
            <option value="">Workspace inteiro</option>
            {snapshot.launches.map((launch) => (
              <option key={launch.id} value={launch.id}>
                {launch.name}
              </option>
            ))}
          </select>
        </label>
        <button className="ui-btn">Filtrar</button>
      </form>
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Etapa</th>
              <th className="px-4 py-3 font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {steps.map(([label, value]) => (
              <tr key={label} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">{label}</td>
                <td className="px-4 py-3 tabular-nums">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <StatGrid {...snapshot.stats} />
      {settings.baselineReached > 0 ? (
        <p className="text-sm leading-6 text-[#4B5563]">
          Pessoas alcançadas começa em {settings.baselineReached}, o histórico
          de demonstração, e soma cada pessoa nova que este painel atendeu.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF]">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Automação</th>
              <th className="px-4 py-3 font-medium">Disparos</th>
              <th className="px-4 py-3 font-medium">DMs enviadas</th>
              <th className="px-4 py-3 font-medium">Cliques</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.automations.map((automation) => (
              <tr key={automation.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">{automation.name}</td>
                <td className="px-4 py-3 tabular-nums">
                  {automation.disparos}
                </td>
                <td className="px-4 py-3 tabular-nums">{automation.dmsSent}</td>
                <td className="px-4 py-3 tabular-nums">{automation.clicks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
