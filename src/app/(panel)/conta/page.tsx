import { Notice, PageHead } from '@/components/ig/shell';
import { oauthConfigured } from '@/lib/ig/oauth';
import { readOAuthPending } from '@/lib/ig/oauth-pending';

import {
  addInstagramAccount,
  pickOAuthAccount,
  switchAccount,
  testConnection,
} from '../../actions';
import { accessTokenOf, requirePanel } from '../../server';

const field =
  'mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-sm text-[#1c1915]';

export default async function ContaPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string; pick?: string }>;
}) {
  const query = await searchParams;
  const { operator, settings, accounts } = await requirePanel();
  const token = accessTokenOf(settings);
  const ready = Boolean(token && settings.igUserId && settings.appSecretEnc);
  const canOauth = oauthConfigured();
  const pending =
    query.pick &&
    (() => {
      const row = readOAuthPending(query.pick);
      if (
        !row ||
        row.operatorId !== operator.id ||
        row.accountId !== settings.id
      ) {
        return null;
      }
      return row;
    })();

  return (
    <div className="space-y-6">
      <PageHead
        title="Conta Instagram"
        text="A conta ativa recebe os comentários. No modo demonstração ela é local. Fora dele, o teste consulta o id na Graph API."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {pending ? (
        <section className="max-w-xl rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5">
          <h3 className="text-lg">Escolha o Instagram</h3>
          <p className="mt-1 text-sm text-[#5e564c]">
            {pending.options.length} conta(s) com Instagram profissional neste
            login. Se faltarem, reconecte e na Meta marque{' '}
            <strong>todas</strong> as Páginas (não só as 4). Páginas sem
            Instagram profissional não aparecem.
          </p>
          <ul className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
            {pending.options.map((option) => (
              <li key={option.pageId}>
                <form action={pickOAuthAccount}>
                  <input type="hidden" name="pendingId" value={pending.id} />
                  <input type="hidden" name="pageId" value={option.pageId} />
                  <button className="flex w-full items-center justify-between rounded-xl border border-[#e4dccf] bg-white px-4 py-3 text-left text-sm hover:border-[#1c1915]">
                    <span>
                      <span className="font-medium">
                        @{option.igUsername || option.igUserId}
                      </span>
                      <span className="mt-0.5 block text-[#6f675c]">
                        {option.accountName || 'Página'} · id {option.pageId}
                      </span>
                    </span>
                    <span className="underline-offset-2 hover:underline">
                      Usar
                    </span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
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
        <div className="mt-5 flex flex-wrap gap-3">
          {canOauth ? (
            <>
              <a
                href="/api/ig/oauth/start?host=facebook"
                className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]"
              >
                Conectar com Facebook Login
              </a>
              <a
                href="/api/ig/oauth/start?host=instagram"
                className="rounded-full border border-[#1c1915] px-5 py-2 text-sm"
              >
                Conectar com Instagram Login
              </a>
            </>
          ) : (
            <p className="text-sm text-[#5e564c]">
              Para conectar sem colar token, configure META_APP_ID e
              META_APP_SECRET no servidor e a URL de retorno
              /api/ig/oauth/callback no app da Meta.
            </p>
          )}
          <form action={testConnection}>
            <button className="rounded-full border border-[#1c1915] px-5 py-2 text-sm">
              Testar conexão
            </button>
          </form>
        </div>
      </section>

      {accounts.length > 1 ? (
        <section className="max-w-xl rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5">
          <h3 className="text-lg">Trocar de conta</h3>
          <ul className="mt-3 space-y-2">
            {accounts.map((account) => (
              <li
                key={account.id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span>
                  @{account.igUsername || 'sem usuário'}
                  {account.id === settings.id ? ' · ativa' : ''}
                </span>
                {account.id !== settings.id ? (
                  <form action={switchAccount}>
                    <input type="hidden" name="accountId" value={account.id} />
                    <button className="underline-offset-2 hover:underline">
                      Usar esta
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="max-w-xl rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5">
        <h3 className="text-lg">Nova conta Instagram</h3>
        <p className="mt-1 text-sm text-[#5e564c]">
          Abre outra conta neste operador, em modo demonstração. Depois você
          cola as credenciais em Configurações.
        </p>
        <form action={addInstagramAccount} className="mt-4 space-y-3">
          <label className="block text-sm">
            Nome da conta
            <input name="accountName" className={field} />
          </label>
          <label className="block text-sm">
            Usuário do Instagram
            <input name="igUsername" className={field} />
          </label>
          <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
            Adicionar conta
          </button>
        </form>
      </section>
    </div>
  );
}
