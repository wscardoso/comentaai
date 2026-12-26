import Link from 'next/link';

import { BrandLockup } from '@/components/ig/brand-mark';
import { PasswordField } from '@/components/ig/password-field';
import { Notice } from '@/components/ig/shell';
import { hashToken } from '@/lib/ig/secrets';
import { getStore } from '@/lib/ig/store';
import { workspaceRoleLabel } from '@/lib/ig/workspace';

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
  const now = new Date();
  const invite = getStore().read((db) => {
    const row = db.invites.find((item) => item.tokenHash === tokenHash);
    if (!row || row.acceptedAt) return null;
    if (new Date(row.expiresAt).getTime() < now.getTime()) return null;
    return row;
  });

  return (
    <div className="rounded-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-8">
      <BrandLockup name={name} />
      <h1 className="text-4xl">Aceitar convite</h1>
      {!invite ? (
        <p className="mt-4 text-sm text-[#B91C1C]">
          Este convite é inválido ou já expirou.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-[#4B5563]">
            Você entrou como {invite.email}, com o papel{' '}
            {workspaceRoleLabel(invite.workspaceRole)}.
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
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
              />
            </label>
            <div className="text-sm">
              <label htmlFor="invite-password">Senha</label>
              <PasswordField
                id="invite-password"
                name="password"
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[#111827]"
              />
            </div>
            <button className="w-full rounded-md bg-[#0F766E] py-2.5 text-sm text-white">
              Criar acesso e entrar
            </button>
          </form>
        </>
      )}
      <p className="mt-4 text-sm text-[#4B5563]">
        Já tem conta?{' '}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
