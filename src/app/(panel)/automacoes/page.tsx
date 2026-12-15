import Link from 'next/link';

import { AutomationRow } from '@/components/ig/automation-row';
import { PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { requirePanel } from '../../server';

export default async function AutomacoesPage() {
  const { operator } = await requirePanel();
  const automations = getStore()
    .read((db) => db.automations)
    .filter((item) => item.operatorId === operator.id);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <PageHead
          title="Automações"
          text="Cada linha escuta uma palavra-chave. Só uma automação dispara por comentário: a palavra mais específica que estiver ligada."
        />
        <Link
          href="/automacoes/nova"
          className="mb-6 shrink-0 rounded-full bg-[#1c1915] px-4 py-2 text-sm text-[#f6f1e8]"
        >
          Nova
        </Link>
      </div>
      {automations.length === 0 ? (
        <p className="text-sm text-[#5e564c]">Nenhuma automação ainda.</p>
      ) : (
        automations.map((automation) => (
          <AutomationRow key={automation.id} automation={automation} />
        ))
      )}
    </div>
  );
}
