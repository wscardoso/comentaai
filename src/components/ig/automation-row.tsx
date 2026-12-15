import Link from 'next/link';

import { toggleAutomation } from '@/app/actions';
import { automationTags } from '@/lib/ig/match';
import type { Automation } from '@/lib/ig/types';

import { DeleteAutomation } from './delete-automation';

export function AutomationRow({ automation }: { automation: Automation }) {
  const tags = automationTags(automation);
  const initial = automation.name.slice(0, 1).toUpperCase();
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-4 sm:flex-row sm:items-center">
      <div
        className="grid size-14 shrink-0 place-items-center rounded-xl text-lg text-white"
        style={{
          background:
            automation.accent === 'black'
              ? '#171410'
              : `hsl(${automation.thumbnailHue} 42% 42%)`,
        }}
        aria-hidden
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-medium">{automation.name}</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className={`rounded-full px-2 py-0.5 text-xs ${
                tag === 'Black'
                  ? 'bg-[#171410] text-[#f6f1e8]'
                  : tag === 'Só seguidores'
                    ? 'bg-[#f3e2c4] text-[#5c4316]'
                    : tag === 'Agente'
                      ? 'bg-[#dce8e1] text-[#1e4634]'
                      : 'bg-[#f3eee6] text-[#5e564c]'
              }`}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3 text-center sm:w-56">
        <div>
          <dt className="text-[11px] tracking-wide text-[#8a7d6e] uppercase">
            Disparos
          </dt>
          <dd className="tabular-nums">{automation.disparos}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-wide text-[#8a7d6e] uppercase">
            DMs
          </dt>
          <dd className="tabular-nums">{automation.dmsSent}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-wide text-[#8a7d6e] uppercase">
            Cliques
          </dt>
          <dd className="tabular-nums">{automation.clicks}</dd>
        </div>
      </dl>
      <div className="flex items-center gap-3 sm:flex-col sm:items-end">
        <form action={toggleAutomation}>
          <input type="hidden" name="id" value={automation.id} />
          <input
            type="hidden"
            name="enabled"
            value={automation.enabled ? '0' : '1'}
          />
          <button
            className={`relative h-7 w-12 rounded-full ${
              automation.enabled ? 'bg-[#2f6b4f]' : 'bg-[#d9d0c4]'
            }`}
            aria-pressed={automation.enabled}
            aria-label={
              automation.enabled ? 'Desligar automação' : 'Ligar automação'
            }
          >
            <span
              className={`absolute top-0.5 size-6 rounded-full bg-white shadow ${
                automation.enabled ? 'left-5' : 'left-0.5'
              }`}
            />
          </button>
        </form>
        <div className="flex gap-3">
          <Link
            href={`/automacoes/${automation.id}/historico`}
            className="text-sm underline-offset-2 hover:underline"
          >
            Histórico
          </Link>
          <Link
            href={`/automacoes/${automation.id}/editar`}
            className="text-sm underline-offset-2 hover:underline"
          >
            Editar
          </Link>
          <DeleteAutomation id={automation.id} />
        </div>
      </div>
    </article>
  );
}
