'use client';

import { switchAccount } from '@/app/actions';

export function AccountSwitcher({
  accountId,
  accounts,
}: {
  accountId: string;
  accounts: { id: string; label: string }[];
}) {
  if (!accounts.length) return null;
  return (
    <form action={switchAccount} className="px-3 pb-3">
      <label className="block text-xs text-slate-400">
        Instagram
        <select
          key={accountId}
          name="accountId"
          defaultValue={accountId}
          className="mt-1 w-full rounded-md border border-slate-700 bg-[#0F172A] px-2 py-2 text-sm text-white"
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          {accounts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <noscript>
        <button className="mt-2 w-full rounded-md bg-white/10 px-2 py-1.5 text-xs">
          Trocar conta
        </button>
      </noscript>
    </form>
  );
}
