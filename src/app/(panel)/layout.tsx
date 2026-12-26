import type { Metadata } from 'next';

import { DirectShell } from '@/components/ig/shell';
import { canManageTeam } from '@/lib/ig/workspace';
import { getStore } from '@/lib/ig/store';

import { accessTokenOf, platformName, requirePanel } from '../server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Painel',
  robots: { index: false, follow: false },
};

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { operator, settings, accounts, workspace, workspaces } =
    await requirePanel();
  const manageTeam = getStore().read((db) =>
    canManageTeam(db, operator, workspace.id)
  );
  return (
    <DirectShell
      title={platformName()}
      username={settings.igUsername || 'conta'}
      sandbox={settings.sandbox}
      hasToken={Boolean(accessTokenOf(settings))}
      isAdmin={operator.role === 'admin'}
      canManageTeam={manageTeam}
      workspaceName={workspace.name}
      workspaceId={workspace.id}
      workspaces={workspaces}
      accountId={settings.id}
      accounts={accounts.map((account) => ({
        id: account.id,
        label: account.placeholder
          ? 'Nenhuma conta conectada'
          : `@${account.igUsername || 'sem usuário'}${account.sandbox ? ' (demonstração)' : ''}`,
      }))}
    >
      {children}
    </DirectShell>
  );
}
