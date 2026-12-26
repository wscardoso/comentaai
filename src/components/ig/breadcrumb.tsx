'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type Crumb = {
  href?: string;
  label: string;
};

const CrumbContext = createContext<{
  extra: string | null;
  setExtra: (value: string | null) => void;
} | null>(null);

function trailFor(pathname: string): Crumb[] {
  if (pathname === '/') return [{ label: 'Painel' }];

  const home: Crumb = { href: '/', label: 'Painel' };

  if (pathname === '/workspaces') {
    return [home, { label: 'Workspaces' }];
  }
  if (pathname === '/resultados') {
    return [home, { label: 'Resultados' }];
  }
  if (pathname === '/automacoes') {
    return [home, { label: 'Automações' }];
  }
  if (pathname === '/automacoes/nova') {
    return [
      home,
      { href: '/automacoes', label: 'Automações' },
      { label: 'Nova' },
    ];
  }
  if (/^\/automacoes\/[^/]+\/editar$/.test(pathname)) {
    return [
      home,
      { href: '/automacoes', label: 'Automações' },
      { label: 'Editar' },
    ];
  }
  if (/^\/automacoes\/[^/]+\/historico$/.test(pathname)) {
    return [
      home,
      { href: '/automacoes', label: 'Automações' },
      { label: 'Histórico' },
    ];
  }
  if (pathname === '/perguntas') {
    return [
      home,
      { href: '/automacoes', label: 'Automações' },
      { label: 'Perguntas de abertura' },
    ];
  }
  if (pathname === '/posts') {
    return [home, { label: 'Conteúdo' }];
  }
  if (pathname === '/lancamentos') {
    return [home, { label: 'Lançamentos' }];
  }
  if (/^\/lancamentos\/[^/]+$/.test(pathname)) {
    return [
      home,
      { href: '/lancamentos', label: 'Lançamentos' },
      { label: 'Lançamento' },
    ];
  }
  if (pathname === '/grupos') {
    return [home, { label: 'Grupos' }];
  }
  if (pathname === '/numero') {
    return [home, { label: 'WhatsApp' }];
  }
  if (pathname === '/conversas') {
    return [home, { label: 'Conversas' }];
  }
  if (/^\/conversas\/[^/]+$/.test(pathname)) {
    return [
      home,
      { href: '/conversas', label: 'Conversas' },
      { label: 'Conversa' },
    ];
  }
  if (pathname === '/pessoas') {
    return [home, { label: 'Pessoas' }];
  }
  if (/^\/pessoas\/[^/]+$/.test(pathname)) {
    return [home, { href: '/pessoas', label: 'Pessoas' }, { label: 'Ficha' }];
  }
  if (pathname === '/equipe') {
    return [home, { label: 'Equipe' }];
  }
  if (pathname === '/configuracoes') {
    return [home, { label: 'Configurações' }];
  }
  if (pathname === '/regras') {
    return [
      home,
      { href: '/configuracoes', label: 'Configurações' },
      { label: 'Regras do Instagram' },
    ];
  }
  if (pathname === '/conta') {
    return [home, { label: 'Conta Instagram' }];
  }
  return [home, { label: 'Painel' }];
}

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [extra, setExtra] = useState<string | null>(null);
  const value = useMemo(() => ({ extra, setExtra }), [extra]);
  return <CrumbContext.Provider value={value}>{children}</CrumbContext.Provider>;
}

export function CrumbLabel({ label }: { label: string }) {
  const setExtra = useContext(CrumbContext)?.setExtra;
  useEffect(() => {
    setExtra?.(label);
    return () => setExtra?.(null);
  }, [label, setExtra]);
  return null;
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const extra = useContext(CrumbContext)?.extra;
  const crumbs = trailFor(pathname).map((crumb, index, list) =>
    extra && index === list.length - 1 ? { ...crumb, label: extra } : crumb
  );

  return (
    <nav aria-label="Caminho" className="mb-4 text-sm text-[#4B5563]">
      <ol className="flex flex-wrap items-center gap-1">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {last || !crumb.href ? (
                <span
                  aria-current={last ? 'page' : undefined}
                  className={last ? 'font-medium text-[#111827]' : undefined}
                >
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="text-[#0F766E] underline-offset-2 hover:underline"
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
