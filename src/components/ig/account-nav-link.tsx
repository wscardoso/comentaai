'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AccountNavLink() {
  const pathname = usePathname();
  const active = pathname === '/conta';
  return (
    <Link
      href="/conta"
      aria-current={active ? 'page' : undefined}
      className={`relative block rounded-md px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
        active
          ? 'bg-white/[0.08] font-medium text-white before:absolute before:top-1 before:bottom-1 before:left-0 before:w-0.5 before:rounded-full before:bg-white'
          : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
      }`}
    >
      Contas do Instagram
    </Link>
  );
}
