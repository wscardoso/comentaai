import Link from 'next/link';

import { BrandLockup } from '@/components/ig/brand-mark';
import { PasswordField } from '@/components/ig/password-field';
import { Notice } from '@/components/ig/shell';

import { resetPassword } from '../../actions';
import { platformName } from '../../server';

export default async function RedefinirSenhaPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; erro?: string }>;
}) {
  const query = await searchParams;
  const name = platformName();
  const token = query.token || '';
  return (
    <div className="rounded-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-8">
      <BrandLockup name={name} />
      <h1 className="text-4xl">Nova senha</h1>
      <p className="mt-2 text-sm leading-6 text-[#4B5563]">
        Escolha uma senha com pelo menos 8 caracteres.
      </p>
      <Notice erro={query.erro} />
      {!token ? (
        <p className="mt-6 text-sm text-[#B91C1C]">
          Falta o token do link. Peça um novo em esqueci a senha.
        </p>
      ) : (
        <form action={resetPassword} className="mt-6 space-y-3">
          <input type="hidden" name="token" value={token} />
          <div className="text-sm">
            <label htmlFor="reset-password">Nova senha</label>
            <PasswordField
              id="reset-password"
              name="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
            />
          </div>
          <button className="w-full rounded-md bg-[#0F766E] py-2.5 text-sm text-white">
            Salvar senha
          </button>
        </form>
      )}
      <p className="mt-4 text-sm text-[#4B5563]">
        <Link href="/entrar" className="underline">
          Voltar ao entrar
        </Link>
      </p>
    </div>
  );
}
