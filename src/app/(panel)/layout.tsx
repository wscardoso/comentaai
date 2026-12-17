import type { Metadata } from 'next';

import { DirectShell } from '@/components/ig/shell';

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
  const { operator, settings } = await requirePanel();
  return (
    <DirectShell
      title={platformName()}
      username={settings.igUsername || 'conta'}
      sandbox={settings.sandbox}
      hasToken={Boolean(accessTokenOf(settings))}
      isAdmin={operator.role === 'admin'}
    >
      {children}
    </DirectShell>
  );
}
