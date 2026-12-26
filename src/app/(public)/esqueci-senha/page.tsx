import Link from 'next/link';

import { BrandLockup } from '@/components/ig/brand-mark';
import { Notice } from '@/components/ig/shell';

import { requestPasswordReset } from '../../actions';
import { platformName } from '../../server';

export default async function EsqueciSenhaPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const name = platformName();
  return (
    <div className="rounded-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-8">
      <BrandLockup name={name} />
      <h1 className="text-4xl">Esqueci a senha</h1>
      <p className="mt-2 text-sm leading-6 text-[#4B5563]">
        Se o e-mail existir nesta instalação, enviamos um link para criar uma
        nova senha.
      </p>
      <Notice erro={query.erro} aviso={query.aviso} />
      <form action={requestPasswordReset} className="mt-6 space-y-3">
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
        <button className="w-full rounded-md bg-[#0F766E] py-2.5 text-sm text-white">
          Enviar link
        </button>
      </form>
      <p className="mt-4 text-sm text-[#4B5563]">
        <Link href="/entrar" className="underline">
          Voltar ao entrar
        </Link>
      </p>
    </div>
  );
}
