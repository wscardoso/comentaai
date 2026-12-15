import { Notice, PageHead } from '@/components/ig/shell';

import { testConnection } from '../../actions';
import { accessTokenOf, requirePanel } from '../../server';

export default async function ContaPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { settings } = await requirePanel();
  const token = accessTokenOf(settings);
  const ready = Boolean(token && settings.igUserId && settings.appSecretEnc);

  return (
    <div>
      <PageHead
        title="Conta Instagram"
        text="A conta que recebe os comentários. No modo demonstração ela é local. Fora dele, o teste consulta o id na Graph API."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      <section className="max-w-xl rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5">
        <p className="text-sm text-[#6f675c]">Conectada como</p>
        <p className="font-display mt-1 text-3xl">
          @{settings.igUsername || 'sem usuário'}
        </p>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-[#6f675c]">Nome no painel</dt>
            <dd>{settings.accountName || '—'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[#6f675c]">Id profissional</dt>
            <dd className="truncate">{settings.igUserId || '—'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[#6f675c]">Modo</dt>
            <dd>{settings.sandbox ? 'Demonstração' : 'API oficial'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[#6f675c]">Credenciais</dt>
            <dd>{ready ? 'Token e segredo salvos' : 'Incompletas'}</dd>
          </div>
        </dl>
        <form action={testConnection} className="mt-5">
          <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
            Testar conexão
          </button>
        </form>
      </section>
    </div>
  );
}
