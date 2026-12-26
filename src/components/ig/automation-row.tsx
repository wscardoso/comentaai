import Link from 'next/link';

import { toggleAutomation } from '@/app/actions';
import { automationTags } from '@/lib/ig/match';
import type { Automation } from '@/lib/ig/types';

import { DeleteAutomation } from './delete-automation';

export function AutomationRow({ automation }: { automation: Automation }) {
  const tags = automationTags(automation);
  const initial = automation.name.slice(0, 1).toUpperCase();
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center">
      <div
        className="grid size-14 shrink-0 place-items-center rounded-xl text-lg text-white"
        style={{
          background:
            automation.accent === 'black'
              ? '#0F172A'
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
                  ? 'bg-[#0F172A] text-[#FFFFFF]'
                  : tag === 'Só seguidores'
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : tag === 'Agente'
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : 'bg-[#F4F6F8] text-[#4B5563]'
              }`}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3 text-center sm:w-56">
        <div>
          <dt className="text-[11px] tracking-wide text-[#6B7280] uppercase">
            Disparos
          </dt>
          <dd className="tabular-nums">{automation.disparos}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-wide text-[#6B7280] uppercase">
            DMs
          </dt>
          <dd className="tabular-nums">{automation.dmsSent}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-wide text-[#6B7280] uppercase">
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
              automation.enabled ? 'bg-[#047857]' : 'bg-[#D1D5DB]'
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
