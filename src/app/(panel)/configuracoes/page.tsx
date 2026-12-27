import Link from 'next/link';

import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';
import { canConnectNumber, canManageTeam } from '@/lib/ig/workspace';
import { canChangePlatformName } from '@/lib/ig/platform';

import {
  addInstagramAccount,
  clearCredentials,
  saveSettings,
  updateWorkspaceName,
} from '../../actions';
import { platformName, requestOrigin, requirePanel } from '../../server';

const field =
  'mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#111827]';

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator, settings, workspace } = await requirePanel();
  const name = platformName();
  const origin = await requestOrigin();
  const canRenamePlatform = getStore().read((db) =>
    canChangePlatformName(db, operator.id)
  );
  const canConnect = getStore().read((db) =>
    canConnectNumber(db, operator, workspace.id)
  );
  const canRename = getStore().read((db) =>
    canManageTeam(db, operator, workspace.id)
  );

  return (
    <div>
      <PageHead
        title="Configurações"
        text="O segredo do app e o token ficam cifrados neste servidor. Os campos de senha vazios não apagam o que já foi salvo."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      <p className="mb-6 flex flex-wrap gap-4 text-sm">
        <Link
          href="/regras"
          className="text-[#0F766E] underline-offset-2 hover:underline"
        >
          Regras do Instagram
        </Link>
        <Link
          href="/perguntas"
          className="text-[#0F766E] underline-offset-2 hover:underline"
        >
          Perguntas de abertura
        </Link>
      </p>
      {canRename ? (
        <form
          action={updateWorkspaceName}
          className="mb-8 max-w-2xl space-y-3"
        >
          <input type="hidden" name="workspaceId" value={workspace.id} />
          <label className="block text-sm">
            Nome do workspace
            <input
              key={`${workspace.id}:${workspace.name}`}
              name="name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={workspace.name}
              className={field}
            />
          </label>
          <button className="rounded-full border border-[#111827] px-5 py-2 text-sm">
            Salvar nome do workspace
          </button>
        </form>
      ) : null}
      {canConnect ? (
      <>
      <form action={saveSettings} className="max-w-2xl space-y-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="sandbox"
            defaultChecked={settings.sandbox}
          />
          Modo demonstração (não chama a Meta)
        </label>
        {canRenamePlatform ? (
          <>
            <label className="block text-sm">
              Nome da plataforma
              <input
                name="platformName"
                required
                minLength={2}
                maxLength={80}
                defaultValue={name}
                className={field}
              />
            </label>
            <p className="text-xs leading-5 text-[#4B5563]">
              Este nome é da instalação. Ele aparece no login, na aba do
              navegador e na barra do painel. Somente o administrador geral
              pode alterar.
            </p>
          </>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Nome da conta
            <input
              name="accountName"
              defaultValue={settings.accountName}
              className={field}
            />
          </label>
          <label className="block text-sm">
            Usuário do Instagram
            <input
              name="igUsername"
              defaultValue={settings.igUsername}
              className={field}
            />
          </label>
          <label className="block text-sm">
            Id da conta profissional
            <input
              name="igUserId"
              defaultValue={settings.igUserId}
              className={field}
            />
          </label>
          <label className="block text-sm">
            Id da Página (Facebook Login)
            <input
              name="pageId"
              defaultValue={settings.pageId}
              className={field}
            />
          </label>
          <label className="block text-sm">
            App ID
            <input
              name="appId"
              defaultValue={settings.appId}
              className={field}
            />
          </label>
          <label className="block text-sm">
            Versão da Graph API
            <input
              name="graphVersion"
              defaultValue={settings.graphVersion}
              className={field}
            />
          </label>
        </div>
        <label className="block text-sm">
          Login
          <select
            name="loginHost"
            defaultValue={settings.loginHost}
            className={field}
          >
            <option value="facebook">
              Facebook Login (graph.facebook.com)
            </option>
            <option value="instagram">
              Instagram Login (graph.instagram.com)
            </option>
          </select>
        </label>
        <label className="block text-sm">
          Token de verificação do webhook
          <input
            name="verifyToken"
            required
            defaultValue={settings.verifyToken}
            className={field}
          />
        </label>
        <p className="text-sm text-[#4B5563]">
          URL do webhook:{' '}
          <span className="break-all">{origin}/api/ig/webhook</span>
        </p>
        <label className="block text-sm">
          App Secret {settings.appSecretEnc ? '(já salvo)' : '(ainda não)'}
          <input
            name="appSecret"
            type="password"
            autoComplete="off"
            placeholder={
              settings.appSecretEnc
                ? 'Deixe em branco para manter'
                : 'Cole o segredo'
            }
            className={field}
          />
        </label>
        <label className="block text-sm">
          Token de acesso{' '}
          {settings.accessTokenEnc ? '(já salvo)' : '(ainda não)'}
          <input
            name="accessToken"
            type="password"
            autoComplete="off"
            placeholder={
              settings.accessTokenEnc
                ? 'Deixe em branco para manter'
                : 'Cole o token'
            }
            className={field}
          />
        </label>
        <button className="rounded-full bg-[#0F766E] px-5 py-2 text-sm text-white">
          Salvar
        </button>
      </form>
      <form action={clearCredentials} className="mt-6">
        <button className="text-sm text-[#B91C1C] underline">
          Apagar token e segredo deste servidor
        </button>
      </form>
      <details className="mt-8 max-w-2xl rounded-xl border border-[#E5E7EB] bg-white p-5">
        <summary className="cursor-pointer text-sm font-medium">
          Avançado: adicionar conta manualmente
        </summary>
        <p className="mt-2 text-sm text-[#4B5563]">
          Para conectar contas reais, use Conta Instagram. Esta opção cria uma conta de demonstração ou para configuração manual.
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
          <button className="rounded-full border border-[#111827] px-5 py-2 text-sm">
            Adicionar conta
          </button>
        </form>
      </details>
      </>
      ) : (
        <p className="text-sm text-[#4B5563]">
          Seu papel neste workspace consulta as configurações. Conectar conta e
          alterar credencial ficam com o dono ou o gestor.
        </p>
      )}
    </div>
  );
}
