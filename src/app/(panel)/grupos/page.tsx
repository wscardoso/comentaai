import { Notice, PageHead } from '@/components/ig/shell';
import { launchesInWorkspace } from '@/lib/ig/launch';
import { getStore } from '@/lib/ig/store';
import { canCreateLaunch } from '@/lib/ig/workspace';

import {
  publishDueGroupPostsAction,
  scheduleGroupPostAction,
} from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

const STATUS: Record<string, string> = {
  scheduled: 'Agendado',
  published: 'Publicado',
  failed: 'Falhou',
  sent: 'Enviado',
};

export default async function GruposPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const query = await searchParams;
  const { operator, workspace } = await requirePanel();
  const snapshot = getStore().read((db) => ({
    canCreate: canCreateLaunch(db, operator, workspace.id),
    launches: launchesInWorkspace(db, workspace.id),
    posts: (db.groupPosts ?? [])
      .filter((item) => item.workspaceId === workspace.id)
      .slice()
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
    sends: (db.groupSends ?? [])
      .filter((item) => item.workspaceId === workspace.id)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    groups: db.launchGroups ?? [],
  }));

  return (
    <div className="space-y-6">
      <PageHead
        title="Grupos"
        text="Conteúdo do lançamento sai nos grupos abertos. Sem número vinculado, o envio fica registrado neste painel."
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {snapshot.canCreate ? (
      <>
      <form action={publishDueGroupPostsAction}>
        <button className="ui-btn">Enviar vencidos</button>
      </form>
      <form
        action={scheduleGroupPostAction}
        className="grid gap-3 rounded-lg border border-[#E5E7EB] bg-white p-4 md:grid-cols-2"
      >
        <label className="text-sm">
          Lançamento
          <select name="launchId" required className="ui-field">
            <option value="">Escolha</option>
            {snapshot.launches.map((launch) => (
              <option key={launch.id} value={launch.id}>
                {launch.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Tipo
          <select name="mediaKind" defaultValue="text" className="ui-field">
            <option value="text">Texto</option>
            <option value="image">Imagem</option>
            <option value="audio">Áudio</option>
            <option value="video">Vídeo</option>
            <option value="file">Arquivo</option>
          </select>
        </label>
        <label className="text-sm md:col-span-2">
          Conteúdo
          <textarea name="body" required rows={3} className="ui-field" />
        </label>
        <label className="text-sm">
          URL da mídia
          <input name="mediaUrl" type="url" className="ui-field" />
        </label>
        <label className="text-sm">
          Horário
          <input
            name="scheduledAt"
            type="datetime-local"
            required
            className="ui-field"
          />
        </label>
        <button className="ui-btn md:col-span-2 md:justify-self-start">
          Programar
        </button>
      </form>
      </>
      ) : (
        <p className="text-sm text-[#4B5563]">
          Seu papel neste workspace consulta os envios. Programar e enviar
          ficam com o dono ou o gestor.
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Conteúdo</th>
              <th className="px-4 py-3 font-medium">Horário</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.posts.map((post) => (
              <tr key={post.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">{post.body}</td>
                <td className="px-4 py-3">{formatSaoPaulo(post.scheduledAt)}</td>
                <td className="px-4 py-3">{STATUS[post.status] || post.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-[#4B5563]">
            <tr>
              <th className="px-4 py-3 font-medium">Grupo</th>
              <th className="px-4 py-3 font-medium">Envio</th>
              <th className="px-4 py-3 font-medium">Quando</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.sends.map((send) => (
              <tr key={send.id} className="border-t border-[#E5E7EB]">
                <td className="px-4 py-3">
                  {snapshot.groups.find((item) => item.id === send.groupId)
                    ?.name || send.groupId}
                </td>
                <td className="px-4 py-3">
                  {STATUS[send.status] || send.status}
                  {send.error ? ` · ${send.error}` : ''}
                </td>
                <td className="px-4 py-3">{formatSaoPaulo(send.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {snapshot.sends.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4B5563]">
            Nenhum envio ainda. O histórico mostra envio ou erro de cada grupo.
          </p>
        ) : null}
      </div>
    </div>
  );
}
