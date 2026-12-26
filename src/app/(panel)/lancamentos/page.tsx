import Link from 'next/link';

import { Notice, PageHead } from '@/components/ig/shell';
import { launchesInWorkspace } from '@/lib/ig/launch';
import { getStore } from '@/lib/ig/store';
import { canCreateLaunch } from '@/lib/ig/workspace';

import { createLaunchAction } from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

export default async function LancamentosPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator, workspace } = await requirePanel();
  const snapshot = getStore().read((db) => ({
    launches: launchesInWorkspace(db, workspace.id),
    canCreate: canCreateLaunch(db, operator, workspace.id),
  }));
  const launches = snapshot.launches;

  return (
    <div className="space-y-6">
      <PageHead
        title="Lançamentos"
        text="A capacidade do grupo é deste lançamento. O link estável manda a pessoa ao grupo aberto."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {snapshot.canCreate ? (
      <form
        action={createLaunchAction}
        className="grid gap-3 rounded-lg border border-[#E5E7EB] bg-white p-4 md:grid-cols-4 md:items-end"
      >
        <label className="text-sm md:col-span-2">
          Nome
          <input name="name" required className="ui-field" />
        </label>
        <label className="text-sm">
          Capacidade do grupo
          <input
            name="capacity"
            type="number"
            min={1}
            defaultValue={100}
            className="ui-field"
          />
        </label>
        <label className="text-sm">
          Margem antes de lotar
          <input
            name="margin"
            type="number"
            min={0}
            defaultValue={0}
            className="ui-field"
          />
        </label>
        <button className="ui-btn md:col-span-4 md:justify-self-start">
          Criar lançamento
        </button>
      </form>
      ) : (
        <p className="text-sm text-[#4B5563]">
          Seu papel neste workspace consulta lançamentos. Criar fica com o dono
          ou o gestor.
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Lançamento</th>
              <th className="px-4 py-3 font-medium">Link estável</th>
              <th className="px-4 py-3 font-medium">Capacidade</th>
              <th className="px-4 py-3 font-medium">Fila</th>
              <th className="px-4 py-3 font-medium">Atualizado</th>
            </tr>
          </thead>
          <tbody>
            {launches.map((launch) => (
              <tr key={launch.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">
                  <Link
                    href={`/lancamentos/${launch.id}`}
                    className="font-medium text-[#0F766E] underline-offset-2 hover:underline"
                  >
                    {launch.name}
                  </Link>
                </td>
                <td className="px-4 py-3">/g/{launch.slug}</td>
                <td className="px-4 py-3 tabular-nums">{launch.capacity}</td>
                <td className="px-4 py-3">
                  {launch.queueEmpty ? 'Sem grupo aberto' : 'Grupo aberto'}
                </td>
                <td className="px-4 py-3">{formatSaoPaulo(launch.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {launches.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4B5563]">
            Nenhum lançamento neste workspace. A nutrição só no Instagram
            continua nas automações.
          </p>
        ) : null}
      </div>
    </div>
  );
}
