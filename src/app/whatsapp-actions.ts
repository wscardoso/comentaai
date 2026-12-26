'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { getStore } from '@/lib/ig/store';
import { canConnectNumber } from '@/lib/ig/workspace';
import {
  disconnectNumber,
  reconnectNumber,
  startPairing,
} from '@/lib/wa/runtime';
import {
  assignLegacyNumber,
  digitsOf,
  numberForAccount,
  upsertWhatsAppNumber,
} from '@/lib/wa/whatsapp';

import { requirePanel } from './server';

function back(
  accountId: string,
  key: 'erro' | 'aviso',
  message: string
): never {
  redirect(
    `/numero?${new URLSearchParams({ conta: accountId, [key]: message }).toString()}`
  );
}

async function context(formData: FormData) {
  const panel = await requirePanel();
  const accountId = String(formData.get('accountId') || panel.settings.id);
  const allowed = getStore().read(
    (db) =>
      canConnectNumber(db, panel.operator, panel.workspace.id) &&
      panel.accounts.some(
        (item) => item.id === accountId && !item.placeholder
      )
  );
  if (!allowed) {
    back(accountId, 'erro', 'Você não pode alterar o WhatsApp desta conta');
  }
  return { ...panel, accountId };
}

function done(accountId: string, message: string): never {
  revalidatePath('/', 'layout');
  back(accountId, 'aviso', message);
}

export async function saveWhatsAppNumber(formData: FormData) {
  const { workspace, accountId } = await context(formData);
  const phone = digitsOf(String(formData.get('phone') ?? '').slice(0, 30));
  const pair = formData.get('intent') === 'pair';
  if (phone.length < 10 || phone.length > 15) {
    back(accountId, 'erro', 'Informe o número com DDI, por exemplo 55');
  }

  let error = '';
  try {
    const existing = getStore().read((db) =>
      numberForAccount(db, workspace.id, accountId)
    );
    // Validate before closing an existing connection.
    if (existing && existing.phone !== phone) {
      const duplicate = getStore().read((db) =>
        db.whatsappNumbers.some(
          (item) => item.id !== existing.id && digitsOf(item.phone) === phone
        )
      );
      if (duplicate) {
        throw new Error('Este número já está cadastrado em outra conta');
      }
      await disconnectNumber(workspace.id, accountId);
    }
    await getStore().transaction((db) => {
      const row = upsertWhatsAppNumber(db, {
        workspaceId: workspace.id,
        accountId,
        phone,
        now: new Date().toISOString(),
      });
      if (!pair && !row.sessionEnc && row.status !== 'connected') {
        row.status = 'disconnected';
      }
      if (pair) {
        row.status = 'pairing';
        row.pairingCode = null;
        row.lastError = null;
      }
    });
    if (pair) {
      const current = getStore().read((db) =>
        numberForAccount(db, workspace.id, accountId)
      );
      if (current?.sessionEnc) {
        await reconnectNumber(workspace.id, accountId);
      } else {
        await startPairing(workspace.id, phone, accountId);
      }
    }
  } catch (err) {
    error =
      err instanceof Error ? err.message : 'Não foi possível salvar o número';
  }
  if (error) back(accountId, 'erro', error);
  done(
    accountId,
    pair
      ? 'Conexão iniciada. Se aparecer um código, digite-o no celular.'
      : 'Número salvo. Você já pode enviar o link direto pelo Instagram.'
  );
}

export async function disconnectWhatsAppNumber(formData: FormData) {
  const { workspace, accountId } = await context(formData);
  await disconnectNumber(workspace.id, accountId);
  done(accountId, 'WhatsApp desconectado. O link direto continua disponível.');
}

export async function removeWhatsAppNumber(formData: FormData) {
  const { workspace, accountId } = await context(formData);
  await disconnectNumber(workspace.id, accountId);
  await getStore().transaction((db) => {
    db.whatsappNumbers = db.whatsappNumbers.filter(
      (item) =>
        !(item.workspaceId === workspace.id && item.accountId === accountId)
    );
    for (const automation of db.automations) {
      if (
        automation.accountId === accountId &&
        automation.destination === 'whatsapp'
      ) {
        automation.enabled = false;
      }
    }
  });
  done(accountId, 'Número removido desta conta.');
}

export async function assignLegacyWhatsApp(formData: FormData) {
  const { workspace, accountId } = await context(formData);
  const numberId = String(formData.get('numberId') ?? '');
  let error = '';
  try {
    await getStore().transaction((db) => {
      assignLegacyNumber(
        db,
        workspace.id,
        numberId,
        accountId,
        new Date().toISOString()
      );
    });
    const number = getStore().read((db) =>
      numberForAccount(db, workspace.id, accountId)
    );
    if (number?.sessionEnc) await reconnectNumber(workspace.id, accountId);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Não foi possível atribuir o número';
  }
  if (error) back(accountId, 'erro', error);
  done(accountId, 'Número atribuído a esta conta.');
}
