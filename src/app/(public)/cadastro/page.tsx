import Link from 'next/link';

import { BrandLockup } from '@/components/ig/brand-mark';
import { PasswordField } from '@/components/ig/password-field';
import { Notice } from '@/components/ig/shell';

import { signupAllowed } from '@/lib/ig/production';
import { getStore } from '@/lib/ig/store';

import { signup } from '../../actions';
import { platformName } from '../../server';

export default async function CadastroPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const query = await searchParams;
  const name = platformName();
  const allowed = getStore().read((db) => signupAllowed(db.operators.length));
  if (!allowed) {
    return (
      <div className="rounded-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-8">
        <BrandLockup name={name} />
        <h1 className="text-4xl">Acesso por convite</h1>
        <p className="mt-2 text-sm leading-6 text-[#4B5563]">
          Peça um convite ao responsável pelo seu workspace para criar sua conta.
        </p>
        <Notice erro={query.erro} />
        <p className="mt-4 text-sm text-[#4B5563]">
          <Link href="/entrar" className="underline">
            Entrar
          </Link>
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-8">
      <BrandLockup name={name} />
      <h1 className="text-4xl">Criar conta</h1>
      <p className="mt-2 text-sm leading-6 text-[#4B5563]">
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
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
          />
        </label>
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
          <label htmlFor="signup-password">Senha</label>
          <PasswordField
            id="signup-password"
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
          />
        </div>
        <button className="w-full rounded-md bg-[#0F766E] py-2.5 text-sm text-white">
          Criar e abrir o painel
        </button>
      </form>
      <p className="mt-4 text-sm text-[#4B5563]">
        Já tem conta?{' '}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
