import { Notice, PageHead } from '@/components/ig/shell';

import { clearCredentials, saveSettings } from '../../actions';
import { platformName, requestOrigin, requirePanel } from '../../server';

const field =
  'mt-1 w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-sm text-[#1c1915]';

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator, settings } = await requirePanel();
  const name = platformName();
  const origin = await requestOrigin();
  const isAdmin = operator.role === 'admin';

  return (
    <div>
      <PageHead
        title="Configurações"
        text="O segredo do app e o token ficam cifrados neste servidor. Os campos de senha vazios não apagam o que já foi salvo."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      <form action={saveSettings} className="max-w-2xl space-y-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="sandbox"
            defaultChecked={settings.sandbox}
          />
          Modo demonstração (não chama a Meta)
        </label>
        {isAdmin ? (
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
            <p className="text-xs leading-5 text-[#6f675c]">
              Este nome é da instalação. Ele aparece no login, na aba do
              navegador e na barra do painel. Só o administrador altera.
            </p>
          </>
        ) : (
          <input type="hidden" name="platformName" value={name} />
        )}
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
        <p className="text-sm text-[#5e564c]">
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
        <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
          Salvar
        </button>
      </form>
      <form action={clearCredentials} className="mt-6">
        <button className="text-sm text-[#8a3b2b] underline">
          Apagar token e segredo deste servidor
        </button>
      </form>
    </div>
  );
}
