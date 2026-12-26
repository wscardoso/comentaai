import Link from 'next/link';

import { AutomationRow } from '@/components/ig/automation-row';
import { Notice, PageHead, StatGrid } from '@/components/ig/shell';
import { DEMO_MEDIA } from '@/lib/ig/seed';
import { funnelOf } from '@/lib/ig/funnel';
import { panelStats } from '@/lib/ig/stats';
import { getStore } from '@/lib/ig/store';

import { simulateComment } from '../actions';
import { requirePanel } from '../server';

const field =
  'mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#111827]';

export default async function PainelPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { settings, workspace } = await requirePanel();
  const db = getStore().read((current) => current);
  const stats = panelStats(db, settings.id);
  const funnel = funnelOf(db, { workspaceId: workspace.id });
  const automations = db.automations
    .filter((item) => item.accountId === settings.id)
    .slice(0, 4);

  return (
    <div className="space-y-8">
      <PageHead
        title="Painel"
        text="Quem comenta a palavra-chave recebe o link no direct e uma resposta pública no comentário."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      <StatGrid {...stats} />
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Funil do workspace</th>
              <th className="px-4 py-3 font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Comentários', funnel.comments],
                ['Directs', funnel.dms],
                ['Respostas', funnel.replies],
                ['Cliques', funnel.clicks],
                ['Entradas em grupo', funnel.entries],
              ] as const
            ).map(([label, value]) => (
              <tr key={label} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">{label}</td>
                <td className="px-4 py-3 tabular-nums">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg">Automações</h3>
          <Link href="/automacoes" className="text-sm underline">
            Ver todas
          </Link>
        </div>
        {automations.map((automation) => (
          <AutomationRow key={automation.id} automation={automation} />
        ))}
      </section>
      <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
        <h3 className="text-lg">Simular comentário</h3>
        <p className="mt-1 text-sm leading-6 text-[#4B5563]">
          {settings.sandbox
            ? `QUERO no post ${DEMO_MEDIA.guia} dispara o guia (só seguidores). BLACK no post ${DEMO_MEDIA.black} dispara a lista. INFO vale em qualquer post. CUPOM está desligada.`
            : `Testa o pipeline sem webhook. Nada é enviado à Meta nesta simulação. QUERO no post ${DEMO_MEDIA.guia} dispara o guia (só seguidores).`}
        </p>
        <form
          action={simulateComment}
          className="mt-4 grid gap-3 sm:grid-cols-2"
        >
          <label className="block text-sm sm:col-span-2">
            Comentário
            <input
              name="text"
              required
              defaultValue="eu quero"
              className={field}
            />
          </label>
          <label className="block text-sm">
            Usuário
            <input name="username" defaultValue="maria" className={field} />
          </label>
          <label className="block text-sm">
            Id do post
            <input
              name="mediaId"
              defaultValue={DEMO_MEDIA.guia}
              className={field}
            />
          </label>
          <label className="block text-sm">
            Segue a conta?
            <select name="follower" defaultValue="yes" className={field}>
              <option value="yes">Sim</option>
              <option value="no">Não</option>
              <option value="unknown">A API não sabe</option>
            </select>
          </label>
          <div className="flex items-end">
            <button className="rounded-full bg-[#0F766E] px-5 py-2 text-sm text-white">
              Processar comentário
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
