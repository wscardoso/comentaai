import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { currentOperator } from '../server';

export const metadata: Metadata = {
  title: 'Entrar',
  robots: { index: false, follow: false },
};

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const operator = await currentOperator();
  if (operator) redirect('/');
  return (
    <div
      className="grid min-h-screen place-items-center bg-[#f3eee6] px-4 text-[#1c1915]"
      style={{ colorScheme: 'light' }}
    >
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
