import Link from 'next/link';

import {
  ImportAccounts,
  PendingButton,
  RemoveAccount,
} from '@/components/ig/account-controls';
import { Notice, PageHead } from '@/components/ig/shell';
import { accountHasData, findInstagramAccount } from '@/lib/ig/accounts';
import { oauthConfig, oauthConfigured } from '@/lib/ig/oauth';
import { readOAuthPending } from '@/lib/ig/oauth-pending';
import { getStore } from '@/lib/ig/store';
import { canConnectNumber } from '@/lib/ig/workspace';

import {
  moveAccountAction,
  refreshFacebookAccounts,
  retryWebhookAction,
} from '../../account-actions';
import { switchAccount, testConnection } from '../../actions';
import { accessTokenOf, requirePanel } from '../../server';

const secondary =
  'rounded-full border border-[#D1D5DB] px-4 py-2 text-sm hover:border-[#111827]';

export default async function ContaPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string; pick?: string }>;
}) {
  const query = await searchParams;
  const { operator, settings, accounts, workspace, workspaces } =
    await requirePanel();

  const view = getStore().read((db) => {
    const canConnect = canConnectNumber(db, operator, workspace.id);
    const targets = workspaces
      .filter((item) => canConnectNumber(db, operator, item.id))
      .map((item) => ({ id: item.id, name: item.name }));
    const row = query.pick ? readOAuthPending(query.pick) : null;
    const pending =
      row &&
      canConnect &&
      row.operatorId === operator.id &&
      (row.workspaceId
        ? row.workspaceId === workspace.id
        : row.accountId === settings.id)
        ? row
        : null;
    const connection = (db.facebookConnections ?? []).find(
      (item) =>
        item.operatorId === operator.id &&
        item.workspaceId === workspace.id &&
        new Date(item.expiresAt).getTime() > Date.now()
    );
    return {
      canConnect,
      targets,
      canRefresh: Boolean(connection),
      pendingId: pending?.id ?? null,
      options:
        pending?.options.map((option) => {
          const existing = findInstagramAccount(db, option.igUserId);
          const accessible = existing
            ? canConnectNumber(db, operator, existing.workspaceId)
            : true;
          return {
            pageId: option.pageId,
            username: option.igUsername || option.igUserId,
            name: option.accountName || 'Página',
            existingWorkspaceId:
              existing && accessible ? existing.workspaceId : null,
            existingWorkspaceName:
              existing && accessible
                ? db.workspaces.find((w) => w.id === existing.workspaceId)
                    ?.name ?? null
                : null,
            blocked: !accessible,
            connected: Boolean(existing && !existing.archivedAt),
          };
        }) ?? [],
      details: accounts.map((account) => {
        const number = (db.whatsappNumbers ?? []).find(
          (item) =>
            item.workspaceId === workspace.id && item.accountId === account.id
        );
        return {
          id: account.id,
          hasData: accountHasData(db, account.id),
          whatsapp: number
            ? {
                ending: number.phone.slice(-4),
                status: number.status,
                hasSession: Boolean(number.sessionEnc),
              }
            : null,
        };
      }),
    };
  });

  const canOauth = oauthConfigured();
  const instagramLogin = Boolean(oauthConfig('instagram'));

  return (
    <div className="space-y-6">
      <PageHead
        title="Contas do Instagram"
        text={`Contas do workspace ${workspace.name}. Escolha uma conta para ver suas automações e conversas.`}
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {query.pick && !view.pendingId && !query.erro ? (
        <Notice erro="Esta seleção expirou ou pertence a outro workspace. Conecte novamente." />
      ) : null}

      {view.pendingId ? (
        <ImportAccounts
          key={view.pendingId}
          pendingId={view.pendingId}
          options={view.options}
          workspaces={view.targets}
          currentWorkspaceId={workspace.id}
        />
      ) : null}

      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg">Adicionar contas</h3>
            <p className="mt-1 text-sm text-[#4B5563]">
              Entre com o Facebook para escolher os perfis profissionais que você administra.
            </p>
          </div>
          {view.canConnect && canOauth ? (
            <div className="flex flex-wrap gap-3">
              <a
                href="/api/ig/oauth/start?host=facebook"
                className="rounded-full bg-[#0F766E] px-5 py-2 text-sm text-white"
              >
                Adicionar contas com Facebook
              </a>
              {view.canRefresh ? (
                <form action={refreshFacebookAccounts}>
                  <PendingButton
                    pendingText="Buscando contas…"
                    className={secondary}
                  >
                    Atualizar lista de contas
                  </PendingButton>
                </form>
              ) : null}
              {instagramLogin ? (
                <a href="/api/ig/oauth/start?host=instagram" className={secondary}>
                  Conectar com Instagram Login
                </a>
              ) : null}
            </div>
          ) : view.canConnect ? (
            <p className="text-sm text-[#4B5563]">
              Configure META_APP_ID e META_APP_SECRET no servidor.
            </p>
          ) : (
            <p className="text-sm text-[#4B5563]">
              Somente o dono ou o gestor pode conectar contas.
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg">Contas deste workspace</h3>
        {accounts.map((account) => {
          const detail = view.details.find((item) => item.id === account.id)!;
          const active = account.id === settings.id;
          const ready = Boolean(
            accessTokenOf(account) && account.igUserId && account.appSecretEnc
          );
          const status = account.placeholder
            ? 'Nenhuma conta conectada'
            : account.sandbox
              ? 'Demonstração'
              : ready
                ? 'Conectada'
                : 'Reconexão necessária';
          const label = account.igUsername
            ? `@${account.igUsername}`
            : account.accountName || 'Nova conta';
          return (
            <article
              key={account.id}
              className={`rounded-2xl border bg-white p-5 ${
                active ? 'border-[#0F766E]' : 'border-[#E5E7EB]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="break-words text-lg font-medium">{label}</h4>
                  <p className="text-sm text-[#4B5563]">
                    {account.accountName}
                  </p>
                </div>
                <p className="text-sm">
                  <span
                    className={
                      ready && !account.sandbox
                        ? 'text-[#047857]'
                        : 'text-[#4B5563]'
                    }
                  >
                    {status}
                  </span>
                  {active ? ' · conta ativa' : ''}
                </p>
              </div>

              {!account.placeholder ? (
                <div className="mt-3 space-y-1 text-sm text-[#4B5563]">
                  <p>
                    WhatsApp:{' '}
                    {detail.whatsapp
                      ? `final ${detail.whatsapp.ending} · ${
                          detail.whatsapp.status === 'connected'
                            ? 'conectado'
                            : detail.whatsapp.status === 'pairing'
                              ? 'aguardando pareamento'
                              : 'link direto disponível'
                        }`
                      : 'nenhum número cadastrado'}
                    {' · '}
                    <Link
                      href={`/numero?conta=${encodeURIComponent(account.id)}`}
                      className="text-[#0F766E] underline"
                    >
                      {detail.whatsapp ? 'Gerenciar' : 'Cadastrar número'}
                    </Link>
                  </p>
                  {!account.sandbox && ready ? (
                    <>
                      <p>
                        Comentários e mensagens:{' '}
                        {account.webhookStatus === 'subscribed'
                          ? 'recebimento ativado'
                          : account.webhookStatus === 'failed'
                            ? `falha ao ativar${account.webhookError ? ` (${account.webhookError})` : ''}`
                            : 'recebimento ainda não verificado'}
                      </p>
                      {account.loginHost === 'facebook' &&
                      !account.grantedScopes?.includes(
                        'instagram_content_publish'
                      ) ? (
                        <p>
                          Para publicar, reconecte pelo Facebook e autorize a publicação de conteúdo.
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                {!active ? (
                  <form action={switchAccount}>
                    <input type="hidden" name="accountId" value={account.id} />
                    <PendingButton pendingText="Trocando…" className={secondary}>
                      Usar esta conta
                    </PendingButton>
                  </form>
                ) : null}
                {view.canConnect && !account.placeholder ? (
                  <>
                    <form action={testConnection}>
                      <input type="hidden" name="accountId" value={account.id} />
                      <PendingButton
                        pendingText="Testando…"
                        className={secondary}
                      >
                        Testar conexão
                      </PendingButton>
                    </form>
                    {!account.sandbox &&
                    ready &&
                    account.webhookStatus !== 'subscribed' ? (
                      <form action={retryWebhookAction}>
                        <input
                          type="hidden"
                          name="accountId"
                          value={account.id}
                        />
                        <PendingButton
                          pendingText="Ativando…"
                          className={secondary}
                        >
                          Ativar recebimento
                        </PendingButton>
                      </form>
                    ) : null}
                    {view.targets.length > 1 && !detail.hasData ? (
                      <form
                        action={moveAccountAction}
                        className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
                      >
                        <input
                          type="hidden"
                          name="accountId"
                          value={account.id}
                        />
                        <select
                          name="workspaceId"
                          aria-label={`Mover ${label} para outro workspace`}
                          required
                          defaultValue=""
                          className="max-w-full rounded-md border border-[#E5E7EB] bg-white px-2 py-2 text-sm"
                        >
                          <option value="" disabled>
                            Mover para…
                          </option>
                          {view.targets
                            .filter((item) => item.id !== workspace.id)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                        </select>
                        <PendingButton
                          pendingText="Movendo…"
                          className={secondary}
                        >
                          Mover
                        </PendingButton>
                      </form>
                    ) : null}
                    <RemoveAccount
                      accountId={account.id}
                      username={label}
                      hasData={detail.hasData}
                    />
                  </>
                ) : null}
              </div>
              {view.canConnect && detail.hasData && view.targets.length > 1 ? (
                <p className="mt-3 text-xs text-[#4B5563]">
                  Esta conta tem dados vinculados, por isso permanece neste workspace.
                </p>
              ) : null}
            </article>
          );
        })}
      </section>
    </div>
  );
}
