import { redirect } from 'next/navigation';

import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { inviteMember } from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

const field =
  'mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-sm text-[#1c1915]';

export default async function EquipePage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator } = await requirePanel();
  if (operator.role !== 'admin') redirect('/');

  const snapshot = getStore().read((db) => ({
    members: db.operators.slice().sort((a, b) => a.name.localeCompare(b.name)),
    invites: db.invites
      .filter((item) => !item.acceptedAt)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }));

  return (
    <div className="space-y-6">
      <PageHead
        title="Equipe"
        text="Só o administrador convida gente e define o papel. O convite chega por e-mail, ou aparece no log do servidor se o SMTP ainda não estiver configurado."
      />
      <Notice erro={query.erro} aviso={query.aviso} />

      <form
        action={inviteMember}
        className="max-w-xl space-y-3 rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5"
      >
        <h3 className="text-lg">Convidar</h3>
        <label className="block text-sm">
          E-mail
          <input name="email" type="email" required className={field} />
        </label>
        <label className="block text-sm">
          Papel
          <select name="role" defaultValue="member" className={field}>
            <option value="member">Membro</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
        <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
          Enviar convite
        </button>
      </form>

      <section className="max-w-xl rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5">
        <h3 className="text-lg">Quem já tem acesso</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {snapshot.members.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between gap-3"
            >
              <span>
                {member.name} · {member.email}
              </span>
              <span className="text-[#6f675c]">
                {member.role === 'admin' ? 'Administrador' : 'Membro'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {snapshot.invites.length ? (
        <section className="max-w-xl rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5">
          <h3 className="text-lg">Convites abertos</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {snapshot.invites.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-3"
              >
                <span>
                  {invite.email} ·{' '}
                  {invite.role === 'admin' ? 'Administrador' : 'Membro'}
                </span>
                <span className="text-[#6f675c]">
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
