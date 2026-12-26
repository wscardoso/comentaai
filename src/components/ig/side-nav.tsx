'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type NavLink = {
  href: string;
  label: string;
  adminOnly?: boolean;
  teamOnly?: boolean;
  match?: (pathname: string) => boolean;
};

type NavGroup = {
  label: string;
  adminOnly?: boolean;
  links: NavLink[];
};

const GROUPS: NavGroup[] = [
  {
    label: 'Instalação',
    adminOnly: true,
    links: [{ href: '/workspaces', label: 'Workspaces', adminOnly: true }],
  },
  {
    label: 'Operação',
    links: [
      {
        href: '/',
        label: 'Painel',
        match: (pathname) => pathname === '/',
      },
      { href: '/resultados', label: 'Resultados' },
    ],
  },
  {
    label: 'Instagram',
    links: [
      {
        href: '/automacoes',
        label: 'Automações',
        match: (pathname) =>
          pathname === '/automacoes' ||
          pathname.startsWith('/automacoes/') ||
          pathname === '/perguntas',
      },
      { href: '/posts', label: 'Conteúdo' },
    ],
  },
  {
    label: 'Lançamento',
    links: [
      { href: '/lancamentos', label: 'Lançamentos' },
      { href: '/grupos', label: 'Grupos' },
      { href: '/numero', label: 'WhatsApp' },
    ],
  },
  {
    label: 'Atendimento',
    links: [
      { href: '/conversas', label: 'Conversas' },
      { href: '/pessoas', label: 'Pessoas' },
    ],
  },
  {
    label: 'Workspace',
    links: [
      { href: '/equipe', label: 'Equipe', teamOnly: true },
      {
        href: '/configuracoes',
        label: 'Configurações',
        match: (pathname) =>
          pathname === '/configuracoes' || pathname === '/regras',
      },
    ],
  },
];

function isActive(link: NavLink, pathname: string): boolean {
  if (link.match) return link.match(pathname);
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

export function SideNav({
  isAdmin = false,
  canManageTeam = false,
}: {
  isAdmin?: boolean;
  canManageTeam?: boolean;
}) {
  const pathname = usePathname();
  const groups = GROUPS.filter((group) => {
    if (group.adminOnly && !isAdmin) return false;
    return true;
  })
    .map((group) => ({
      ...group,
      links: group.links.filter((link) => {
        if (link.adminOnly && !isAdmin) return false;
        if (link.teamOnly && !canManageTeam && !isAdmin) return false;
        return true;
      }),
    }))
    .filter((group) => group.links.length > 0);

  return (
    <nav
      aria-label="Painel"
      className="flex flex-col gap-4 px-3 pb-3 md:px-3 md:pb-0"
    >
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1 text-xs text-slate-500">{group.label}</p>
          <div className="flex flex-col gap-0.5">
            {group.links.map((link) => {
              const active = isActive(link, pathname);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative rounded-md px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                    active
                      ? 'bg-white/[0.08] font-medium text-white before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-white'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
