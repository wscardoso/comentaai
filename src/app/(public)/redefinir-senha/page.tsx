import Link from 'next/link';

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
    <div className="rounded-3xl border border-[#e4dccf] bg-[#fffdf8] p-8">
      <p className="text-[11px] tracking-[0.2em] text-[#8a7d6e]">{name}</p>
      <h1 className="font-display mt-2 text-4xl">Nova senha</h1>
      <p className="mt-2 text-sm leading-6 text-[#5e564c]">
        Escolha uma senha com pelo menos 8 caracteres.
      </p>
      <Notice erro={query.erro} />
      {!token ? (
        <p className="mt-6 text-sm text-[#8a3b2b]">
          Falta o token do link. Peça um novo em esqueci a senha.
        </p>
      ) : (
        <form action={resetPassword} className="mt-6 space-y-3">
          <input type="hidden" name="token" value={token} />
          <label className="block text-sm">
            Nova senha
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
            Salvar senha
          </button>
        </form>
      )}
      <p className="mt-4 text-sm text-[#5e564c]">
        <Link href="/entrar" className="underline">
          Voltar ao entrar
        </Link>
      </p>
    </div>
  );
}
