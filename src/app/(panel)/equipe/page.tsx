import { redirect } from 'next/navigation';

import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';
import { canManageTeam, workspaceRoleLabel } from '@/lib/ig/workspace';

import { inviteMember } from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

export default async function EquipePage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator, workspace } = await requirePanel();
  const allowed = getStore().read((db) =>
    canManageTeam(db, operator, workspace.id)
  );
  if (!allowed) redirect('/');

  const snapshot = getStore().read((db) => ({
    members: db.members
      .filter((item) => item.workspaceId === workspace.id)
      .map((item) => ({
        ...item,
        operator: db.operators.find((row) => row.id === item.operatorId),
      }))
      .sort((a, b) =>
        (a.operator?.name || '').localeCompare(b.operator?.name || '')
      ),
    invites: db.invites
      .filter((item) => !item.acceptedAt && item.workspaceId === workspace.id)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }));

  return (
    <div className="space-y-6">
      <PageHead
        title="Equipe"
        text="O convite coloca a pessoa neste workspace. Ela passa a ver a mesma conta Instagram, sem ganhar uma operação paralela."
      />
      <Notice erro={query.erro} aviso={query.aviso} />

      <form action={inviteMember} className="ui-card max-w-xl space-y-3">
        <h3 className="text-lg font-medium">Convidar</h3>
        <label className="block text-sm">
          E-mail
          <input name="email" type="email" required className="ui-field" />
        </label>
        <label className="block text-sm">
          Papel
          <select name="role" defaultValue="agent" className="ui-field">
            <option value="manager">Gestor</option>
            <option value="agent">Atendente</option>
            <option value="viewer">Leitura</option>
          </select>
        </label>
        <button className="ui-btn">Enviar convite</button>
      </form>

      <section className="ui-card max-w-xl">
        <h3 className="text-lg font-medium">Quem já tem acesso</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {snapshot.members.map((member) => (
            <li
              key={`${member.workspaceId}-${member.operatorId}`}
              className="flex items-center justify-between gap-3"
            >
              <span>
                {member.operator?.name} · {member.operator?.email}
              </span>
              <span className="text-[#4B5563]">
                {workspaceRoleLabel(member.role)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {snapshot.invites.length ? (
        <section className="ui-card max-w-xl">
          <h3 className="text-lg font-medium">Convites abertos</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {snapshot.invites.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-3"
              >
                <span>
                  {invite.email} · {workspaceRoleLabel(invite.workspaceRole)}
                </span>
                <span className="text-[#4B5563]">
                  até {formatSaoPaulo(invite.expiresAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
