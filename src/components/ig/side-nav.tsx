'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/automacoes', label: 'Automações' },
  { href: '/automacoes/nova', label: 'Nova automação' },
  { href: '/perguntas', label: 'Perguntas de abertura' },
  { href: '/regras', label: 'Regras do Instagram' },
  { href: '/posts', label: 'Programar posts' },
  { href: '/resultados', label: 'Resultados' },
  { href: '/configuracoes', label: 'Configurações' },
];

export function SideNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 px-3 pb-3 md:flex-col md:flex-nowrap md:px-3 md:pb-0">
      {LINKS.map((link) => {
        const active =
          link.href === '/automacoes'
            ? pathname === '/automacoes' ||
              (pathname.startsWith('/automacoes/') &&
                !pathname.startsWith('/automacoes/nova'))
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-xl px-3 py-2 text-sm whitespace-nowrap ${
              active
                ? 'bg-white/10 text-white'
                : 'text-[#d9cfc3] hover:bg-white/5'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
