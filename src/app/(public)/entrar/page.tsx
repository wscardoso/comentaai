import Link from 'next/link';

import { BrandMark } from '@/components/ig/brand-mark';
import { PasswordField } from '@/components/ig/password-field';
import { Notice } from '@/components/ig/shell';

import { signupAllowed } from '@/lib/ig/production';
import { getStore } from '@/lib/ig/store';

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
    <div className="rounded-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-8">
      <div className="mb-4 flex justify-center">
        <BrandMark size={96} alt={name} />
      </div>
      <h1 className="text-3xl">Entrar no {name}</h1>
      <p className="mt-2 text-sm leading-6 text-[#4B5563]">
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
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
          />
        </label>
        <div className="text-sm">
          <label htmlFor="login-password">Senha</label>
          <PasswordField
            id="login-password"
            name="password"
            required
            autoComplete="current-password"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
          />
        </div>
        <button className="w-full rounded-md bg-[#0F766E] py-2.5 text-sm text-white">
          Entrar
        </button>
      </form>
      <p className="mt-4 text-sm text-[#4B5563]">
        <Link href="/esqueci-senha" className="underline">
          Esqueci a senha
        </Link>
      </p>
      {getStore().read((db) => signupAllowed(db.operators.length)) ? (
        <p className="mt-2 text-sm text-[#4B5563]">
          Primeira vez?{' '}
          <Link href="/cadastro" className="underline">
            Criar conta
          </Link>
        </p>
      ) : null}
    </div>
  );
}
