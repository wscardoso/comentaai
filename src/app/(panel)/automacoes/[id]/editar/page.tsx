import { notFound } from 'next/navigation';

import { AutomationForm } from '@/components/ig/automation-form';
import { CrumbLabel } from '@/components/ig/breadcrumb';
import { Notice, PageHead } from '@/components/ig/shell';
import { launchesInWorkspace } from '@/lib/ig/launch';
import { getStore } from '@/lib/ig/store';
import { numberForAccount } from '@/lib/wa/whatsapp';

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
  const { settings, workspace } = await requirePanel();
  const snapshot = getStore().read((db) => ({
    automation:
      db.automations.find(
        (item) => item.id === id && item.accountId === settings.id
      ) ?? null,
    launches: launchesInWorkspace(db, workspace.id).filter(
      (launch) => launch.accountId === settings.id
    ),
    hasWhatsApp: Boolean(numberForAccount(db, workspace.id, settings.id)),
  }));
  if (!snapshot.automation) notFound();
  const canListPosts = Boolean(
    !settings.sandbox && accessTokenOf(settings) && settings.igUserId
  );
  return (
    <div>
      <CrumbLabel label={snapshot.automation.name} />
      <PageHead title="Editar automação" text={snapshot.automation.name} />
      <Notice erro={query.erro} />
      <AutomationForm
        action={updateAutomation}
        automation={snapshot.automation}
        canListPosts={canListPosts}
        launches={snapshot.launches}
        hasWhatsApp={snapshot.hasWhatsApp}
      />
    </div>
  );
}
