import { PageHead, StatGrid } from '@/components/ig/shell';
import { panelStats } from '@/lib/ig/stats';
import { getStore } from '@/lib/ig/store';

import { requirePanel } from '../../server';

export default async function ResultadosPage() {
  const { operator, settings } = await requirePanel();
  const db = getStore().read((current) => current);
  const stats = panelStats(db, operator.id);
  const automations = db.automations.filter(
    (item) => item.operatorId === operator.id
  );

  return (
    <div className="space-y-6">
      <PageHead
        title="Resultados"
        text="DMs, pessoas, cliques e automações ligadas saem dos contadores deste painel. Cada clique no link rastreado soma de novo."
      />
      <StatGrid {...stats} />
      {settings.baselineReached > 0 ? (
        <p className="text-sm leading-6 text-[#5e564c]">
          Pessoas alcançadas começa em {settings.baselineReached}, o histórico
          de demonstração, e soma cada pessoa nova que este painel atendeu.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-[#e4dccf] bg-[#fffdf8]">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-[#6f675c]">
            <tr>
              <th className="px-4 py-3 font-medium">Automação</th>
              <th className="px-4 py-3 font-medium">Disparos</th>
              <th className="px-4 py-3 font-medium">DMs enviadas</th>
              <th className="px-4 py-3 font-medium">Cliques</th>
            </tr>
          </thead>
          <tbody>
            {automations.map((automation) => (
              <tr key={automation.id} className="border-t border-[#efe7db]">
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
