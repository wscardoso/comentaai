'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';

import {
  cancelOAuthImport,
  importOAuthAccounts,
  removeAccountAction,
} from '@/app/account-actions';

export function PendingButton({
  children,
  pendingText,
  className,
}: {
  children: React.ReactNode;
  pendingText: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`${className ?? ''} cursor-pointer disabled:cursor-wait disabled:opacity-60`}
    >
      {pending ? pendingText : children}
    </button>
  );
}

export type ImportOption = {
  pageId: string;
  username: string;
  name: string;
  existingWorkspaceId: string | null;
  existingWorkspaceName: string | null;
  blocked: boolean;
  connected: boolean;
};

export function ImportAccounts({
  pendingId,
  options,
  workspaces,
  currentWorkspaceId,
}: {
  pendingId: string;
  options: ImportOption[];
  workspaces: { id: string; name: string }[];
  currentWorkspaceId: string;
}) {
  const available = options.filter((item) => !item.blocked);
  const [selected, setSelected] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        options.map((item) => [
          item.pageId,
          item.existingWorkspaceId || currentWorkspaceId,
        ])
      )
  );
  const [batch, setBatch] = useState(currentWorkspaceId);
  const [search, setSearch] = useState('');
  const visible = options.filter((item) =>
    `${item.username} ${item.name}`
      .toLocaleLowerCase('pt-BR')
      .includes(search.toLocaleLowerCase('pt-BR'))
  );

  function toggle(pageId: string) {
    setSelected((current) =>
      current.includes(pageId)
        ? current.filter((id) => id !== pageId)
        : [...current, pageId]
    );
  }

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
      <h3 className="text-lg">Escolha as contas do Instagram</h3>
      <p className="mt-1 text-sm text-[#4B5563]">
        Marque as contas e escolha o workspace de cada uma. Se faltar alguma,
        conecte novamente e autorize todas as Páginas no Facebook.
      </p>
      <form action={importOAuthAccounts} className="mt-4 space-y-4">
        <input type="hidden" name="pendingId" value={pendingId} />
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            aria-label="Buscar conta"
            placeholder="Buscar conta"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="ui-field mt-0 min-w-0 flex-1"
          />
          <button
            type="button"
            className="ui-btn-secondary cursor-pointer"
            onClick={() => setSelected(available.map((item) => item.pageId))}
          >
            Selecionar todas
          </button>
          <button
            type="button"
            className="ui-btn-secondary cursor-pointer"
            onClick={() => setSelected([])}
          >
            Limpar seleção
          </button>
        </div>
        {workspaces.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="batch-workspace">Enviar selecionadas para</label>
            <select
              id="batch-workspace"
              value={batch}
              onChange={(event) => setBatch(event.target.value)}
              className="min-w-0 max-w-full rounded-md border border-[#E5E7EB] bg-white px-2 py-2"
            >
              {workspaces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selected.length}
              className="ui-btn-secondary cursor-pointer disabled:opacity-50"
              onClick={() =>
                setDestinations((current) => {
                  const next = { ...current };
                  for (const id of selected) {
                    const option = options.find((item) => item.pageId === id);
                    if (option && !option.connected) next[id] = batch;
                  }
                  return next;
                })
              }
            >
              Aplicar
            </button>
          </div>
        ) : null}
        {selected.map((pageId) => (
          <span key={pageId} hidden>
            <input type="hidden" name="selected" value={pageId} />
            <input
              type="hidden"
              name={`workspace:${pageId}`}
              value={destinations[pageId] || currentWorkspaceId}
            />
          </span>
        ))}
        <ul className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
          {visible.map((item) => (
            <li
              key={item.pageId}
              className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <label className="flex min-w-0 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  disabled={item.blocked}
                  checked={selected.includes(item.pageId)}
                  onChange={() => toggle(item.pageId)}
                />
                <span className="min-w-0 break-words">
                  <span className="block font-medium">@{item.username}</span>
                  <span className="block text-[#4B5563]">
                    {item.name}
                    {item.connected
                      ? ` · já conectada${item.existingWorkspaceName ? ` em ${item.existingWorkspaceName}` : ''}`
                      : ''}
                  </span>
                </span>
              </label>
              <select
                aria-label={`Workspace de @${item.username}`}
                value={destinations[item.pageId] || currentWorkspaceId}
                disabled={item.blocked || item.connected}
                onChange={(event) =>
                  setDestinations((current) => ({
                    ...current,
                    [item.pageId]: event.target.value,
                  }))
                }
                className="w-full rounded-md border border-[#E5E7EB] bg-white px-2 py-2 text-sm sm:w-72"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>
                    {workspace.name}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <ImportButton count={selected.length} />
        </div>
      </form>
      <form action={cancelOAuthImport} className="mt-3">
        <input type="hidden" name="pendingId" value={pendingId} />
        <button className="cursor-pointer text-sm text-[#4B5563] underline">
          Cancelar
        </button>
      </form>
    </section>
  );
}

function ImportButton({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || count === 0}
      className="cursor-pointer rounded-full bg-[#0F766E] px-5 py-2 text-sm text-white disabled:opacity-50"
    >
      {pending
        ? 'Conectando contas…'
        : count === 1
          ? 'Conectar 1 conta'
          : `Conectar ${count} contas`}
    </button>
  );
}

export function RemoveAccount({
  accountId,
  username,
  hasData,
}: {
  accountId: string;
  username: string;
  hasData: boolean;
}) {
  return (
    <form
      action={removeAccountAction}
      onSubmit={(event) => {
        const detail = hasData
          ? ' As publicações pendentes serão canceladas, o WhatsApp será desconectado e o histórico será preservado.'
          : '';
        if (!confirm(`Remover ${username} do painel?${detail}`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="accountId" value={accountId} />
      <PendingButton
        pendingText="Removendo…"
        className="text-sm text-[#B91C1C] underline-offset-2 hover:underline"
      >
        Remover
      </PendingButton>
    </form>
  );
}
