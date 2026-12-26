import Link from 'next/link';

import { PendingButton } from '@/components/ig/account-controls';
import { PostForm } from '@/components/ig/post-form';
import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';
import { canReplyInbox } from '@/lib/ig/workspace';

import {
  createPost,
  deletePost,
  publishDue,
  publishPost,
  retryFailedPostsAction,
} from '../../actions';
import { formatSaoPaulo, requirePanel } from '../../server';

const STATUS: Record<string, string> = {
  scheduled: 'Agendado',
  published: 'Publicado',
  failed: 'Falhou',
};

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string; conta?: string }>;
}) {
  const query = await searchParams;
  const { settings, workspace, operator } = await requirePanel();
  const snapshot = getStore().read((db) => {
    const accounts = db.settings.filter(
      (item) => item.workspaceId === workspace.id
    );
    const ids = new Set(accounts.map((item) => item.id));
    return {
      accounts,
      posts: db.posts
        .filter((item) => ids.has(item.accountId))
        .slice()
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
      canEdit: canReplyInbox(db, operator, workspace.id),
    };
  });
  const filter = snapshot.accounts.find((item) => item.id === query.conta);
  const posts = filter
    ? snapshot.posts.filter((item) => item.accountId === filter.id)
    : snapshot.posts;
  const labelOf = (accountId: string) => {
    const account = snapshot.accounts.find((item) => item.id === accountId);
    if (!account) return 'Conta removida';
    const label = account.igUsername
      ? `@${account.igUsername}`
      : account.accountName;
    return account.archivedAt ? `${label} (removida)` : label;
  };
  const active = snapshot.accounts.filter(
    (item) => !item.archivedAt && !item.placeholder
  );
  const hasFailed = snapshot.posts.some(
    (post) =>
      post.status === 'failed' &&
      snapshot.accounts.some(
        (account) => account.id === post.accountId && !account.archivedAt
      )
  );

  return (
    <div>
      <PageHead
        title="Conteúdo"
        text={`Publicações de todas as contas do workspace ${workspace.name}.`}
      />
      <Notice erro={query.erro} aviso={query.aviso} />
      {snapshot.canEdit ? (
        <div className="mb-4 flex flex-wrap gap-3">
          <form action={publishDue}>
            <PendingButton
              pendingText="Publicando…"
              className="rounded-full border border-[#111827] px-4 py-2 text-sm"
            >
              Publicar vencidos
            </PendingButton>
          </form>
          {hasFailed ? (
            <form action={retryFailedPostsAction}>
              <PendingButton
                pendingText="Tentando novamente…"
                className="rounded-full border border-[#B91C1C] px-4 py-2 text-sm text-[#B91C1C]"
              >
                Tentar novamente as que falharam
              </PendingButton>
            </form>
          ) : null}
        </div>
      ) : null}
      {active.length > 1 ? (
        <nav aria-label="Filtrar publicações" className="mb-4 flex flex-wrap gap-2 text-sm">
          <Link
            href="/posts"
            className={`rounded-full border px-3 py-1 ${!filter ? 'border-[#0F766E] text-[#0F766E]' : 'border-[#E5E7EB]'}`}
          >
            Todas as contas
          </Link>
          {active.map((account) => (
            <Link
              key={account.id}
              href={`/posts?conta=${encodeURIComponent(account.id)}`}
              className={`rounded-full border px-3 py-1 ${filter?.id === account.id ? 'border-[#0F766E] text-[#0F766E]' : 'border-[#E5E7EB]'}`}
            >
              {labelOf(account.id)}
            </Link>
          ))}
        </nav>
      ) : null}
      {!posts.length ? (
        <p className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-sm text-[#4B5563]">
          Nenhuma publicação agendada.
        </p>
      ) : null}
      <ul className="space-y-3">
        {posts.map((post) => {
          const archived = Boolean(
            snapshot.accounts.find((item) => item.id === post.accountId)?.archivedAt
          );
          return (
            <li
              key={post.id}
              className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {STATUS[post.status]}{' '}
                  <span className="font-normal text-[#0F766E]">
                    · {labelOf(post.accountId)}
                  </span>
                </p>
                <p className="text-xs text-[#4B5563]">
                  {formatSaoPaulo(post.scheduledAt)} · horário de Brasília
                </p>
              </div>
              <p className="mt-2 text-sm whitespace-pre-wrap">{post.caption}</p>
              <p className="mt-1 break-all text-xs text-[#4B5563]">
                {post.mediaKind === 'carousel'
                  ? 'Carrossel'
                  : post.mediaKind === 'reel'
                    ? 'Reel'
                    : post.mediaKind === 'story'
                      ? 'Story'
                      : 'Imagem'}
                {post.imageUrl || post.videoUrl ? (
                  <>
                    {' · '}
                    <a
                      href={post.imageUrl || post.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      {(post.imageUrl || post.videoUrl).slice(0, 64)}
                    </a>
                  </>
                ) : null}
              </p>
              {post.error ? (
                <p className="mt-2 text-sm text-[#B91C1C]">{post.error}</p>
              ) : null}
              {post.mediaId ? (
                <p className="mt-1 text-xs text-[#4B5563]">
                  Mídia {post.mediaId}
                </p>
              ) : null}
              {snapshot.canEdit ? (
                <div className="mt-3 flex gap-3 text-sm">
                  {post.status !== 'published' && !archived ? (
                    <form action={publishPost}>
                      <input type="hidden" name="id" value={post.id} />
                      <PendingButton
                        pendingText="Publicando…"
                        className="underline-offset-2 hover:underline"
                      >
                        {post.status === 'failed' ? 'Tentar novamente' : 'Publicar agora'}
                      </PendingButton>
                    </form>
                  ) : null}
                  <form action={deletePost}>
                    <input type="hidden" name="id" value={post.id} />
                    <button className="text-[#B91C1C] underline-offset-2 hover:underline">
                      {post.status === 'published' ? 'Remover da lista' : 'Apagar'}
                    </button>
                  </form>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {snapshot.canEdit && active.length ? (
        <PostForm
          key={`${workspace.id}:${settings.id}`}
          action={createPost}
          currentAccountId={settings.id}
          workspaceId={workspace.id}
          accounts={active.map((account) => ({
            id: account.id,
            label: `${labelOf(account.id)}${account.sandbox ? ' (demonstração)' : ''}`,
            needsPermission:
              !account.sandbox &&
              (account.loginHost === 'facebook'
                ? !account.grantedScopes?.includes('instagram_content_publish')
                : !account.grantedScopes?.includes('instagram_business_content_publish')),
          }))}
        />
      ) : null}
      {snapshot.canEdit && !active.length ? (
        <p className="mt-6 text-sm">
          <Link href="/conta" className="text-[#0F766E] underline">
            Conecte uma conta do Instagram
          </Link>{' '}
          para agendar publicações.
        </p>
      ) : null}
    </div>
  );
}
