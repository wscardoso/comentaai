import Link from 'next/link';

import { Notice } from '@/components/ig/shell';

import { login } from '../../actions';
import { platformName } from '../../server';

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const name = platformName();
  return (
    <div className="rounded-3xl border border-[#e4dccf] bg-[#fffdf8] p-8">
      <p className="text-[11px] tracking-[0.2em] text-[#8a7d6e]">
        {name}
      </p>
      <h1 className="font-display mt-2 text-4xl">Entrar no {name}</h1>
      <p className="mt-2 text-sm leading-6 text-[#5e564c]">
        Painel de comentário para direct. A conta de operador fica neste
        servidor.
      </p>
      <Notice erro={query.erro} aviso={query.aviso} />
      <form action={login} className="mt-6 space-y-3">
        <label className="block text-sm">
          E-mail
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <label className="block text-sm">
          Senha
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <button className="w-full rounded-full bg-[#1c1915] py-2.5 text-sm text-[#f6f1e8]">
          Entrar
        </button>
      </form>
      <p className="mt-4 text-sm text-[#5e564c]">
        <Link href="/esqueci-senha" className="underline">
          Esqueci a senha
        </Link>
      </p>
      <p className="mt-2 text-sm text-[#5e564c]">
        Primeira vez?{' '}
        <Link href="/cadastro" className="underline">
          Criar conta
        </Link>
      </p>
    </div>
  );
}
