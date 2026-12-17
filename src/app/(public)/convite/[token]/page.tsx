import Link from 'next/link';

import { Notice } from '@/components/ig/shell';
import { hashToken } from '@/lib/ig/secrets';
import { getStore } from '@/lib/ig/store';

import { acceptInvite } from '../../../actions';
import { platformName } from '../../../server';

export default async function ConvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const name = platformName();
  const tokenHash = hashToken(token);
  const invite = getStore().read((db) => {
    const row = db.invites.find((item) => item.tokenHash === tokenHash);
    if (!row || row.acceptedAt) return null;
    if (new Date(row.expiresAt).getTime() < Date.now()) return null;
    return row;
  });

  return (
    <div className="rounded-3xl border border-[#e4dccf] bg-[#fffdf8] p-8">
      <p className="text-[11px] tracking-[0.2em] text-[#8a7d6e]">{name}</p>
      <h1 className="font-display mt-2 text-4xl">Aceitar convite</h1>
      {!invite ? (
        <p className="mt-4 text-sm text-[#8a3b2b]">
          Este convite é inválido ou já expirou.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-[#5e564c]">
            Você entrou como {invite.email}, com o papel{' '}
            {invite.role === 'admin' ? 'administrador' : 'membro'}.
          </p>
          <Notice erro={query.erro} />
          <form action={acceptInvite} className="mt-6 space-y-3">
            <input type="hidden" name="token" value={token} />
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
              Criar acesso e entrar
            </button>
          </form>
        </>
      )}
      <p className="mt-4 text-sm text-[#5e564c]">
        Já tem conta?{' '}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
