import { notFound } from 'next/navigation';

import { AutomationForm } from '@/components/ig/automation-form';
import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { updateAutomation } from '../../../../actions';
import { accessTokenOf, requirePanel } from '../../../../server';

export default async function EditarAutomacaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { settings } = await requirePanel();
  const automation = getStore().read(
    (db) =>
      db.automations.find(
        (item) => item.id === id && item.accountId === settings.id
      ) ?? null
  );
  if (!automation) notFound();
  const canListPosts = Boolean(
    !settings.sandbox && accessTokenOf(settings) && settings.igUserId
  );
  return (
    <div>
      <PageHead title="Editar automação" text={automation.name} />
      <Notice erro={query.erro} />
      <AutomationForm
        action={updateAutomation}
        automation={automation}
        canListPosts={canListPosts}
      />
    </div>
  );
}
