import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CrumbLabel } from '@/components/ig/breadcrumb';
import { Notice, PageHead } from '@/components/ig/shell';
import { groupsOf } from '@/lib/ig/launch';
import { getStore } from '@/lib/ig/store';
import { canCreateLaunch } from '@/lib/ig/workspace';

import { addLaunchGroupAction, refreshOccupancyAction } from '../../../actions';
import { whatsappState } from '@/lib/wa/whatsapp';
import { formatSaoPaulo, requirePanel } from '../../../server';

const GROUP_STATUS: Record<string, string> = {
  open: 'Aberto',
  full: 'Cheio',
  closed: 'Fechado',
};

export default async function LancamentoPage({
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
    const launch =
      db.launches.find(
        (item) => item.id === id && item.workspaceId === workspace.id
      ) ?? null;
    return {
      launch,
      groups: launch ? groupsOf(db, launch.id) : [],
      entries: launch
        ? db.launchEntries.filter((item) => item.launchId === launch.id).length
        : 0,
      canCreate: canCreateLaunch(db, operator, workspace.id),
      live: launch
        ? whatsappState(db, workspace.id, launch.accountId) === 'connected'
        : false,
    };
  });
  if (!snapshot.launch) notFound();
  const launch = snapshot.launch;

  return (
    <div className="space-y-6">
      <CrumbLabel label={launch.name} />
      <PageHead
        title={launch.name}
        text={`Link estável /g/${launch.slug}. Capacidade ${launch.capacity}, margem ${launch.margin}.`}
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {launch.queueEmpty ? (
        <p className="rounded-lg border border-[#B45309] bg-white px-4 py-3 text-sm">
          A fila está sem grupo aberto. Cadastre o próximo convite para o link
          estável voltar a encaminhar.
        </p>
      ) : null}
      <p className="text-sm text-[#4B5563]">
        {snapshot.entries} entradas registradas pelo link estável.{' '}
        <Link href="/lancamentos" className="text-[#0F766E] underline-offset-2 hover:underline">
          Voltar
        </Link>
      </p>
      {snapshot.live && snapshot.canCreate ? (
        <form action={refreshOccupancyAction}>
          <input type="hidden" name="voltar" value={`/lancamentos/${launch.id}`} />
          <button className="ui-btn">Atualizar ocupação real</button>
        </form>
      ) : null}
      {snapshot.canCreate ? (
      <form
        action={addLaunchGroupAction}
        className="grid gap-3 rounded-lg border border-[#E5E7EB] bg-white p-4 md:grid-cols-[1fr_2fr_auto] md:items-end"
      >
        <input type="hidden" name="launchId" value={launch.id} />
        <label className="text-sm">
          Nome do grupo
          <input name="name" required className="ui-field" />
        </label>
        <label className="text-sm">
          Link de convite
          <input
            name="inviteUrl"
            type="url"
            required
            placeholder="https://chat.whatsapp.com/"
            className="ui-field"
          />
        </label>
        <button className="ui-btn">Cadastrar grupo</button>
      </form>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Grupo</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Ocupação</th>
              <th className="px-4 py-3 font-medium">Convite</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.groups.map((group) => (
              <tr key={group.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3 font-medium">{group.name}</td>
                <td className="px-4 py-3">
                  {GROUP_STATUS[group.status] || group.status}
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {group.filled} / {Math.max(1, group.capacity - launch.margin)}
                </td>
                <td className="px-4 py-3">{group.inviteUrl}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {snapshot.groups.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4B5563]">
            Cadastre o primeiro grupo com o link de convite.
          </p>
        ) : null}
      </div>
      <p className="text-xs text-[#4B5563]">
        Atualizado em {formatSaoPaulo(launch.updatedAt)}
      </p>
    </div>
  );
}
