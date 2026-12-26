import Link from 'next/link';

import { AutomationRow } from '@/components/ig/automation-row';
import { PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { requirePanel } from '../../server';

export default async function AutomacoesPage() {
  const { settings } = await requirePanel();
  const automations = getStore()
    .read((db) => db.automations)
    .filter((item) => item.accountId === settings.id);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHead
          title="Automações"
          text="Cada linha escuta uma palavra-chave. Só uma automação dispara por comentário: a palavra mais específica que estiver ligada."
        />
        <div className="mb-6 flex shrink-0 flex-wrap items-center gap-3">
          <Link
            href="/perguntas"
            className="text-sm text-[#0F766E] underline-offset-2 hover:underline"
          >
            Perguntas de abertura
          </Link>
          <Link
            href="/automacoes/nova"
            className="rounded-full bg-[#0F766E] px-4 py-2 text-sm text-white"
          >
            Nova
          </Link>
        </div>
      </div>
      {automations.length === 0 ? (
        <p className="text-sm text-[#4B5563]">Nenhuma automação ainda.</p>
      ) : (
        automations.map((automation) => (
          <AutomationRow key={automation.id} automation={automation} />
        ))
      )}
    </div>
  );
}
