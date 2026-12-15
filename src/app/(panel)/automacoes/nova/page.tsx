import { AutomationForm } from '@/components/ig/automation-form';
import { Notice, PageHead } from '@/components/ig/shell';

import { createAutomation } from '../../../actions';

export default async function NovaAutomacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const query = await searchParams;
  return (
    <div>
      <PageHead
        title="Nova automação"
        text="A palavra-chave no comentário manda o link no direct e publica a resposta no comentário."
      />
      <Notice erro={query.erro} />
      <AutomationForm action={createAutomation} />
    </div>
  );
}
