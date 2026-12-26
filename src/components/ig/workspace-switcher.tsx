'use client';

import { switchWorkspace } from '@/app/actions';
import type { Workspace } from '@/lib/ig/types';

export function WorkspaceSwitcher({
  workspaceId,
  workspaces,
}: {
  workspaceId?: string;
  workspaces: Workspace[];
}) {
  if (workspaces.length < 2) return null;
  return (
    <form action={switchWorkspace} className="px-3 pb-3">
      <label className="block text-xs text-slate-400">
        Workspace
        <select
          key={workspaceId}
          name="workspaceId"
          defaultValue={workspaceId}
          className="mt-1 w-full rounded-md border border-slate-700 bg-[#0F172A] px-2 py-2 text-sm text-white"
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          {workspaces.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <button className="mt-2 w-full rounded-md bg-white/10 px-2 py-1.5 text-xs">
        Trocar workspace
      </button>
    </form>
  );
}
