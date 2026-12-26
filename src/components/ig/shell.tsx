import Link from 'next/link';

import { logout } from '@/app/actions';
import type { Workspace } from '@/lib/ig/types';

import { AccountNavLink } from './account-nav-link';
import { BrandMark } from './brand-mark';
import { BreadcrumbProvider, Breadcrumbs } from './breadcrumb';
import { SideNav } from './side-nav';
import { AccountSwitcher } from './account-switcher';
import { WorkspaceSwitcher } from './workspace-switcher';

export function DirectShell({
  title,
  username,
  sandbox,
  hasToken,
  isAdmin = false,
  canManageTeam = false,
  workspaceName,
  workspaceId,
  workspaces = [],
  accountId,
  accounts = [],
  children,
}: {
  title: string;
  username: string;
  sandbox: boolean;
  hasToken: boolean;
  isAdmin?: boolean;
  canManageTeam?: boolean;
  workspaceName?: string;
  workspaceId?: string;
  workspaces?: Workspace[];
  accountId?: string;
  accounts?: { id: string; label: string }[];
  children: React.ReactNode;
}) {
  return (
    <div
      className="min-h-screen bg-[#F4F6F8] text-[#111827] md:flex"
      style={{ colorScheme: 'light' }}
    >
      <aside className="flex w-full flex-col bg-[#0F172A] text-white md:min-h-screen md:w-64 md:shrink-0">
        <Link href="/" className="flex items-center gap-3 px-5 py-6">
          <BrandMark size={40} />
          <span className="min-w-0">
            <p className="text-xl font-semibold leading-tight">{title}</p>
            <p className="mt-1 text-sm leading-snug text-slate-400">
              {workspaceName || title}
            </p>
          </span>
        </Link>
        <WorkspaceSwitcher workspaceId={workspaceId} workspaces={workspaces} />
        {accountId ? (
          <AccountSwitcher accountId={accountId} accounts={accounts} />
        ) : null}
        <SideNav isAdmin={isAdmin} canManageTeam={canManageTeam} />
        <div className="mt-auto hidden border-t border-white/10 px-5 py-4 md:block">
          <AccountNavLink />
          <p className="mt-1 text-xs text-slate-400">@{username}</p>
          <form action={logout} className="mt-3">
            <button className="text-xs text-slate-400 underline-offset-2 hover:underline">
              Sair
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3 md:hidden">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <BrandMark size={28} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">
                {title}
              </span>
              <span className="block text-xs leading-snug text-[#4B5563]">
                {workspaceName || title}
              </span>
            </span>
          </Link>
          <form action={logout}>
            <button className="text-sm text-[#4B5563]">Sair</button>
          </form>
        </div>
        {sandbox ? (
          <p className="bg-amber-50 px-5 py-2 text-sm text-[#B45309] md:px-10">
            Modo demonstração. Nada é enviado à Meta. Os números iniciais são do
            painel de exemplo.
          </p>
        ) : !hasToken ? (
          <p className="bg-red-50 px-5 py-2 text-sm text-[#B91C1C] md:px-10">
            Falta o token da Meta. Os comentários reais ficam de fora até você
            colar as credenciais em Configurações.
          </p>
        ) : (
          <p className="bg-emerald-50 px-5 py-2 text-sm text-[#047857] md:px-10">
            Conta ligada à API oficial. O webhook usa o segredo salvo neste
            servidor.
          </p>
        )}
        <div className="mx-auto max-w-6xl px-5 py-8 md:px-10">
          <BreadcrumbProvider>
            <Breadcrumbs />
            {children}
          </BreadcrumbProvider>
        </div>
      </div>
    </div>
  );
}

export function PageHead({ title, text }: { title: string; text?: string }) {
  return (
    <header className="mb-6">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {text ? (
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#4B5563]">
          {text}
        </p>
      ) : null}
    </header>
  );
}

const AVISOS: Record<string, string> = {
  sent: 'Direct e resposta pública registrados.',
  gate: 'Pedido de confirmação enviado, sem o link. A pessoa responde SEGUINDO para receber.',
  salvo:
    'Configurações salvas neste servidor. O token não volta para o navegador.',
  credenciais_removidas:
    'Token e segredo do app foram apagados deste servidor.',
  nao_segue:
    'Automação só para seguidores: essa pessoa não segue, então nada foi enviado.',
  sem_automacao: 'Nenhuma automação ligada combinou com esse comentário.',
  janela_7_dias: 'Comentário fora da janela de 7 dias da resposta privada.',
  proprio_comentario: 'Comentário da própria conta, ignorado.',
};

export function Notice({ erro, aviso }: { erro?: string; aviso?: string }) {
  const text = erro || (aviso ? AVISOS[aviso] || aviso : '');
  if (!text) return null;
  return (
    <p
      className={`mb-4 rounded-lg px-4 py-3 text-sm ${
        erro ? 'bg-red-50 text-[#B91C1C]' : 'bg-emerald-50 text-[#047857]'
      }`}
    >
      {text}
    </p>
  );
}

export function StatGrid({
  dmsSent,
  peopleReached,
  clicks,
  automationsOn,
}: {
  dmsSent: number;
  peopleReached: number;
  clicks: number;
  automationsOn: number;
}) {
  const cards = [
    ['DMs enviadas', dmsSent],
    ['Pessoas alcançadas', peopleReached],
    ['Cliques no link', clicks],
    ['Automações ligadas', automationsOn],
  ] as const;
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map(([label, value]) => (
        <article
          key={label}
          className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-4"
        >
          <p className="text-sm text-[#4B5563]">{label}</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
        </article>
      ))}
    </section>
  );
}
