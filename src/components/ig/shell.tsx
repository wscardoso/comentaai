import Link from 'next/link';

import { logout } from '@/app/actions';

import { SideNav } from './side-nav';

export function DirectShell({
  title,
  username,
  sandbox,
  hasToken,
  isAdmin = false,
  children,
}: {
  title: string;
  username: string;
  sandbox: boolean;
  hasToken: boolean;
  isAdmin?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className="min-h-screen bg-[#f3eee6] text-[#1c1915] md:flex"
      style={{ colorScheme: 'light' }}
    >
      <aside className="flex w-full flex-col bg-[#171410] text-[#f6f1e8] md:min-h-screen md:w-64 md:shrink-0">
        <Link href="/" className="block px-5 py-6">
          <p className="text-[11px] tracking-[0.2em] text-[#c4b6a6] uppercase">
            Instagram
          </p>
          <p className="font-display mt-1 text-[1.7rem] leading-none">
            {title}
          </p>
        </Link>
        <SideNav isAdmin={isAdmin} />
        <div className="mt-auto hidden border-t border-white/10 px-5 py-4 md:block">
          <Link href="/conta" className="block text-sm text-[#f6f1e8]">
            Conta Instagram
          </Link>
          <p className="mt-1 text-xs text-[#b7ab9e]">@{username}</p>
          <form action={logout} className="mt-3">
            <button className="text-xs text-[#b7ab9e] underline-offset-2 hover:underline">
              Sair
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b border-[#e4dccf] px-5 py-3 md:hidden">
          <Link href="/conta" className="text-sm">
            @{username}
          </Link>
          <form action={logout}>
            <button className="text-sm text-[#6f675c]">Sair</button>
          </form>
        </div>
        {sandbox ? (
          <p className="bg-[#efe2c9] px-5 py-2 text-sm text-[#5c4a32] md:px-10">
            Modo demonstração. Nada é enviado à Meta. Os números iniciais são do
            painel de exemplo.
          </p>
        ) : !hasToken ? (
          <p className="bg-[#f3d6cc] px-5 py-2 text-sm text-[#6b2e22] md:px-10">
            Falta o token da Meta. Os comentários reais ficam de fora até você
            colar as credenciais em Configurações.
          </p>
        ) : (
          <p className="bg-[#dce8e1] px-5 py-2 text-sm text-[#1e4634] md:px-10">
            Conta ligada à API oficial. O webhook usa o segredo salvo neste
            servidor.
          </p>
        )}
        <div className="mx-auto max-w-5xl px-5 py-8 md:px-10">{children}</div>
      </div>
    </div>
  );
}

export function PageHead({ title, text }: { title: string; text?: string }) {
  return (
    <header className="mb-6">
      <h2 className="font-display text-3xl tracking-tight">{title}</h2>
      {text ? (
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#5e564c]">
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
      className={`mb-4 rounded-xl px-4 py-3 text-sm ${
        erro ? 'bg-[#f3d6cc] text-[#6b2e22]' : 'bg-[#e7efe9] text-[#1e4634]'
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
          className="rounded-2xl border border-[#e4dccf] bg-[#fffdf8] px-4 py-4 shadow-[0_1px_0_rgba(28,25,21,0.04)]"
        >
          <p className="text-sm text-[#6f675c]">{label}</p>
          <p className="font-display mt-2 text-4xl tabular-nums">{value}</p>
        </article>
      ))}
    </section>
  );
}
