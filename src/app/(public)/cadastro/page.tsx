import Link from 'next/link';

import { Notice } from '@/components/ig/shell';

import { signup } from '../../actions';
import { platformName } from '../../server';

export default async function CadastroPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const query = await searchParams;
  const name = platformName();
  return (
    <div className="rounded-3xl border border-[#e4dccf] bg-[#fffdf8] p-8">
      <p className="text-[11px] tracking-[0.2em] text-[#8a7d6e]">
        {name}
      </p>
      <h1 className="font-display mt-2 text-4xl">Criar conta</h1>
      <p className="mt-2 text-sm leading-6 text-[#5e564c]">
        Ao criar a conta, o painel abre em modo demonstração com as automações
        de exemplo de {name}. Nada é publicado na Meta até você desligar a
        demonstração e colar as credenciais.
      </p>
      <Notice erro={query.erro} />
      <form action={signup} className="mt-6 space-y-3">
        <label className="block text-sm">
          Seu nome
          <input
            name="name"
            required
            autoComplete="name"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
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
            minLength={8}
            autoComplete="new-password"
            className="mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-[#1c1915]"
          />
        </label>
        <button className="w-full rounded-full bg-[#1c1915] py-2.5 text-sm text-[#f6f1e8]">
          Criar e abrir o painel
        </button>
      </form>
      <p className="mt-4 text-sm text-[#5e564c]">
        Já tem conta?{' '}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
