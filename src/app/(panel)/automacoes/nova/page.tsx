import { AutomationForm } from '@/components/ig/automation-form';
import { Notice, PageHead } from '@/components/ig/shell';
import { launchesInWorkspace } from '@/lib/ig/launch';
import { getStore } from '@/lib/ig/store';
import { numberForAccount } from '@/lib/wa/whatsapp';

import { createAutomation } from '../../../actions';
import { accessTokenOf, requirePanel } from '../../../server';

export default async function NovaAutomacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const query = await searchParams;
  const { settings, workspace } = await requirePanel();
  const canListPosts = Boolean(
    !settings.sandbox && accessTokenOf(settings) && settings.igUserId
  );
  const launches = getStore().read((db) =>
    launchesInWorkspace(db, workspace.id).filter(
      (launch) => launch.accountId === settings.id
    )
  );
  const hasWhatsApp = getStore().read((db) =>
    Boolean(numberForAccount(db, workspace.id, settings.id))
  );
  return (
    <div>
      <PageHead
        title="Nova automação"
        text="A palavra-chave no comentário manda o link no direct e publica a resposta no comentário."
      />
      <Notice erro={query.erro} />
      <AutomationForm
        action={createAutomation}
        canListPosts={canListPosts}
        launches={launches}
        hasWhatsApp={hasWhatsApp}
      />
    </div>
  );
}
