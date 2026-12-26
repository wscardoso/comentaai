import Link from 'next/link';

import { PendingButton } from '@/components/ig/account-controls';
import { PairingRefresh } from '@/components/ig/pairing-refresh';
import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';
import { canConnectNumber } from '@/lib/ig/workspace';

import { refreshOccupancyAction } from '../../actions';
import { requirePanel } from '../../server';
import {
  assignLegacyWhatsApp,
  disconnectWhatsAppNumber,
  removeWhatsAppNumber,
  saveWhatsAppNumber,
} from '../../whatsapp-actions';

const STATE: Record<string, string> = {
  connected: 'Ligado',
  disconnected: 'Desconectado',
  none: 'Sem número',
  pairing: 'Aguardando o código',
};

export default async function NumeroPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string; conta?: string }>;
}) {
  const query = await searchParams;
  const { operator, workspace, accounts, settings } = await requirePanel();
  const realAccounts = accounts.filter((item) => !item.placeholder);
  const selected =
    realAccounts.find((item) => item.id === query.conta) ??
    realAccounts.find((item) => item.id === settings.id) ??
    realAccounts[0];

  const snapshot = getStore().read((db) => ({
    canConnect: canConnectNumber(db, operator, workspace.id),
    numbers: (db.whatsappNumbers ?? [])
      .filter((item) => item.workspaceId === workspace.id)
      .map((item) => ({
        id: item.id,
        accountId: item.accountId ?? null,
        phone: item.phone,
        status: item.status,
        pairingCode: item.pairingCode,
        lastError: item.lastError,
        hasSession: Boolean(item.sessionEnc),
      })),
  }));
  const number = selected
    ? snapshot.numbers.find((item) => item.accountId === selected.id)
    : undefined;
  const legacy = snapshot.numbers.filter((item) => !item.accountId);
  const pairing = snapshot.numbers.some((item) => item.status === 'pairing');

  return (
    <div className="space-y-6">
      <PairingRefresh active={pairing} />
      <PageHead
        title="WhatsApp"
        text="Cada conta do Instagram pode ter seu próprio número. Cadastre o telefone para enviar um link direto pelo Instagram. Para lançamentos, conecte o número e acompanhe os grupos."
      />
      <Notice erro={query.erro} aviso={query.aviso} />

      {!selected ? (
        <p className="text-sm text-[#4B5563]">
          Adicione uma conta em{' '}
          <Link href="/conta" className="underline">
            Contas do Instagram
          </Link>{' '}
          para cadastrar um WhatsApp.
        </p>
      ) : (
        <>
          <ul className="grid gap-2 sm:grid-cols-2">
            {realAccounts.map((account) => {
              const row = snapshot.numbers.find(
                (item) => item.accountId === account.id
              );
              return (
                <li key={account.id}>
                  <Link
                    href={`/numero?conta=${encodeURIComponent(account.id)}`}
                    aria-current={account.id === selected.id ? 'page' : undefined}
                    className={`block rounded-lg border bg-white p-3 text-sm ${
                      account.id === selected.id
                        ? 'border-[#0F766E]'
                        : 'border-[#E5E7EB]'
                    }`}
                  >
                    <span className="block font-medium">
                      @{account.igUsername || account.accountName}
                    </span>
                    <span className="text-[#4B5563]">
                      {row
                        ? `${row.phone} · ${STATE[row.status] || row.status}`
                        : 'Sem número'}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <section className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <h3 className="text-lg">
              WhatsApp de @{selected.igUsername || selected.accountName}
            </h3>
            <p className="mt-2 text-sm">
              Estado: {STATE[number?.status || 'none'] || number?.status}
            </p>
            {number?.lastError ? (
              <p className="mt-2 text-sm text-[#B45309]">{number.lastError}</p>
            ) : null}
            {number && !number.hasSession && number.status !== 'pairing' ? (
              <p className="mt-2 text-sm text-[#4B5563]">
                O link direto funciona sem conectar o aparelho.
              </p>
            ) : null}
          </section>

          {number?.status === 'pairing' && number.pairingCode ? (
            <section className="rounded-lg border border-[#E5E7EB] bg-white p-4">
              <h3 className="text-sm font-medium">Código de pareamento</h3>
              <p className="mt-2 text-3xl font-semibold tracking-[0.3em]">
                {number.pairingCode}
              </p>
              <p className="mt-3 text-sm text-[#4B5563]">
                No celular: WhatsApp → Aparelhos conectados → Conectar um
                aparelho → Conectar com número de telefone. Digite o código acima.
              </p>
            </section>
          ) : null}

          {snapshot.canConnect ? (
            <>
              {!number
                ? legacy.map((item) => (
                    <form
                      key={item.id}
                      action={assignLegacyWhatsApp}
                      className="rounded-lg border border-[#E5E7EB] bg-white p-4 text-sm"
                    >
                      <p>
                        O número {item.phone} foi cadastrado anteriormente neste
                        workspace e ainda não pertence a uma conta.
                      </p>
                      <input type="hidden" name="accountId" value={selected.id} />
                      <input type="hidden" name="numberId" value={item.id} />
                      <button className="ui-btn-secondary mt-3 cursor-pointer">
                        Usar este número em @{selected.igUsername}
                      </button>
                    </form>
                  ))
                : null}

              <form
                key={selected.id}
                action={saveWhatsAppNumber}
                className="space-y-3 rounded-lg border border-[#E5E7EB] bg-white p-4"
              >
                <input type="hidden" name="accountId" value={selected.id} />
                <label className="block text-sm">
                  Número com DDI
                  <input
                    name="phone"
                    required
                    inputMode="tel"
                    placeholder="55..."
                    defaultValue={number?.phone || ''}
                    className="ui-field"
                  />
                </label>
                <div className="flex flex-wrap gap-3">
                  <button
                    name="intent"
                    value="save"
                    className="ui-btn-secondary cursor-pointer"
                  >
                    Salvar número
                  </button>
                  {number?.status !== 'connected' ? (
                    <button
                      name="intent"
                      value="pair"
                      className="ui-btn cursor-pointer"
                    >
                      {number?.hasSession ? 'Reconectar' : 'Conectar para lançamentos'}
                    </button>
                  ) : null}
                </div>
              </form>

              {number ? (
                <div className="flex flex-wrap gap-3">
                  {number.status === 'connected' ? (
                    <form action={refreshOccupancyAction}>
                      <input
                        type="hidden"
                        name="accountId"
                        value={selected.id}
                      />
                      <input
                        type="hidden"
                        name="voltar"
                        value="/numero"
                      />
                      <PendingButton pendingText="Atualizando…" className="ui-btn">
                        Atualizar ocupação
                      </PendingButton>
                    </form>
                  ) : null}
                  {number.status !== 'disconnected' || number.hasSession ? (
                    <form action={disconnectWhatsAppNumber}>
                      <input type="hidden" name="accountId" value={selected.id} />
                      <PendingButton
                        pendingText="Desconectando…"
                        className="ui-btn-secondary"
                      >
                        Desconectar
                      </PendingButton>
                    </form>
                  ) : null}
                  <form action={removeWhatsAppNumber}>
                    <input type="hidden" name="accountId" value={selected.id} />
                    <PendingButton
                      pendingText="Removendo…"
                      className="px-3 py-2 text-sm text-[#B91C1C] underline"
                    >
                      Remover número
                    </PendingButton>
                  </form>
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-[#4B5563]">
              Seu papel neste workspace consulta o número. Conectar fica com o
              dono ou o gestor.
            </p>
          )}
        </>
      )}
    </div>
  );
}
