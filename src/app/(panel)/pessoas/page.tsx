import Link from 'next/link';

import { PageHead } from '@/components/ig/shell';
import { contactsInWorkspace } from '@/lib/ig/contact';
import { getStore } from '@/lib/ig/store';

import { formatSaoPaulo, requirePanel } from '../../server';

export default async function PessoasPage() {
  const { workspace } = await requirePanel();
  const people = getStore().read((db) => contactsInWorkspace(db, workspace.id));

  return (
    <div className="space-y-6">
      <PageHead
        title="Pessoas"
        text="Cada comentário, resposta e clique atualiza a ficha da pessoa neste workspace."
      />
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Pessoa</th>
              <th className="px-4 py-3 font-medium">Última atividade</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">
                  <Link
                    href={`/pessoas/${person.id}`}
                    className="font-medium text-[#0F766E] underline-offset-2 hover:underline"
                  >
                    @{person.username || person.igsid}
                  </Link>
                </td>
                <td className="px-4 py-3">{formatSaoPaulo(person.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {people.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4B5563]">
            Nenhuma pessoa ainda. Um comentário simulado ou real cria a ficha.
          </p>
        ) : null}
      </div>
    </div>
  );
}
