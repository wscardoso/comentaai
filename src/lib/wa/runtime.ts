import makeWASocket, {
  Browsers,
  DisconnectReason,
  type WASocket,
} from '@whiskeysockets/baileys';

import { decryptSecret, encryptSecret } from '../ig/secrets';
import { getStore } from '../ig/store';
import type { GroupPost, LaunchGroup, WhatsAppNumber } from '../ig/types';
import { authStateFromSession, parseSession, serializeSession } from './auth-state';
import {
  applyGroupOccupancy,
  bindGroupJid,
  digitsOf,
  inviteCodeOf,
  numberInWorkspace,
  recordGroupJoin,
  recordGroupLeave,
} from './whatsapp';

type LiveSocket = {
  sock: WASocket;
  workspaceId: string;
  numberId: string;
};

type RuntimeState = {
  sockets: Map<string, LiveSocket>;
  timers: Map<string, ReturnType<typeof setTimeout>>;
  attempts: Map<string, number>;
};

const GLOBAL_STATE = '__comentaaiWaRuntimeV2';
const GLOBAL_RESTORE = '__comentaaiWaRestoreV2';

function runtime(): RuntimeState {
  const bag = globalThis as typeof globalThis & {
    [GLOBAL_STATE]?: RuntimeState;
  };
  if (!bag[GLOBAL_STATE]) {
    bag[GLOBAL_STATE] = {
      sockets: new Map(),
      timers: new Map(),
      attempts: new Map(),
    };
  }
  return bag[GLOBAL_STATE];
}

function nowIso(): string {
  return new Date().toISOString();
}

function phoneFromJid(jid: string | undefined): string {
  if (!jid) return '';
  return digitsOf(jid.split('@')[0] ?? '');
}

function numberById(numberId: string): WhatsAppNumber | null {
  return getStore().read(
    (db) =>
      (db.whatsappNumbers ?? []).find((item) => item.id === numberId) ?? null
  );
}

function numberForLaunch(workspaceId: string, launchId: string) {
  return getStore().read((db) => {
    const launch = db.launches.find(
      (item) => item.id === launchId && item.workspaceId === workspaceId
    );
    if (!launch) return null;
    return numberInWorkspace(db, workspaceId, launch.accountId);
  });
}

function isCurrent(numberId: string, sock: WASocket): boolean {
  return runtime().sockets.get(numberId)?.sock === sock;
}

function clearTimer(numberId: string): void {
  const timer = runtime().timers.get(numberId);
  if (timer) clearTimeout(timer);
  runtime().timers.delete(numberId);
}

function stopSocket(numberId: string): LiveSocket | undefined {
  clearTimer(numberId);
  const existing = runtime().sockets.get(numberId);
  runtime().sockets.delete(numberId);
  if (existing) {
    try {
      existing.sock.end(undefined);
    } catch {
      /* already closed */
    }
  }
  return existing;
}

async function syncGroup(
  sock: WASocket,
  numberId: string,
  group: LaunchGroup
): Promise<void> {
  let jid = group.waJid;
  if (!jid) {
    const code = inviteCodeOf(group.inviteUrl);
    if (!code) return;
    const info = await sock.groupGetInviteInfo(code);
    jid = info.id;
  }
  const meta = await sock.groupMetadata(jid);
  if (!isCurrent(numberId, sock)) return;
  const own = digitsOf(numberById(numberId)?.phone ?? '');
  const members = (meta.participants ?? [])
    .map((item) => phoneFromJid(item.phoneNumber || item.id))
    .filter((phone) => phone && phone !== own);
  await getStore().transaction((db) => {
    if (!isCurrent(numberId, sock)) return;
    bindGroupJid(db, group.id, jid!);
    const known = new Set(
      (db.groupMembers ?? [])
        .filter((item) => item.groupId === group.id && !item.leftAt)
        .map((item) => item.phone)
    );
    const stamp = nowIso();
    for (const phone of members) {
      if (!known.has(phone)) {
        recordGroupJoin(db, { groupId: group.id, phone, now: stamp });
      }
    }
    for (const phone of known) {
      if (!members.includes(phone)) {
        recordGroupLeave(db, { groupId: group.id, phone, now: stamp });
      }
    }
    applyGroupOccupancy(db, {
      groupId: group.id,
      filled: members.length,
      now: stamp,
    });
  });
}

function groupsForNumber(numberId: string): LaunchGroup[] {
  return getStore().read((db) => {
    const number = (db.whatsappNumbers ?? []).find(
      (item) => item.id === numberId
    );
    if (!number?.accountId) return [];
    const launches = new Set(
      db.launches
        .filter(
          (item) =>
            item.workspaceId === number.workspaceId &&
            item.accountId === number.accountId
        )
        .map((item) => item.id)
    );
    return (db.launchGroups ?? []).filter(
      (item) =>
        item.workspaceId === number.workspaceId && launches.has(item.launchId)
    );
  });
}

async function syncNumberGroups(sock: WASocket, numberId: string): Promise<void> {
  for (const group of groupsForNumber(numberId)) {
    try {
      await syncGroup(sock, numberId, group);
    } catch {
      console.error('[comentaai] falha ao ler ocupação do grupo');
    }
  }
}

function scheduleReconnect(numberId: string, immediate = false): void {
  const state = runtime();
  clearTimer(numberId);
  const attempt = state.attempts.get(numberId) ?? 0;
  state.attempts.set(numberId, attempt + 1);
  const delay = immediate ? 500 : Math.min(60_000, 2_000 * 2 ** Math.min(attempt, 5));
  const timer = setTimeout(() => {
    state.timers.delete(numberId);
    const number = numberById(numberId);
    if (!number?.accountId || !number.sessionEnc) return;
    void openSocket(numberId, false).catch(() => {
      console.error('[comentaai] falha ao reconectar WhatsApp');
      scheduleReconnect(numberId);
    });
  }, delay);
  timer.unref?.();
  state.timers.set(numberId, timer);
}

async function openSocket(numberId: string, requestCode: boolean): Promise<void> {
  const initial = numberById(numberId);
  if (!initial?.accountId) throw new Error('Número sem conta do Instagram');
  stopSocket(numberId);

  const stored = initial.sessionEnc ? decryptSecret(initial.sessionEnc) : null;
  const parsed = parseSession(stored);
  let sock: WASocket | null = null;

  const save = async (opened = false) => {
    await getStore().transaction((db) => {
      if (!sock || !isCurrent(numberId, sock)) return;
      const row = db.whatsappNumbers.find((item) => item.id === numberId);
      if (!row) return;
      row.sessionEnc = encryptSecret(serializeSession(auth.snapshot()));
      if (opened) {
        row.status = 'connected';
        row.pairingCode = null;
        row.lastError = null;
      }
      row.updatedAt = nowIso();
    });
  };

  const auth = authStateFromSession(parsed, () => save());
  sock = makeWASocket({
    auth: auth.state,
    browser: Browsers.windows('Chrome'),
    printQRInTerminal: false,
    autoConnect: false,
    syncFullHistory: false,
  });
  const current = sock;
  runtime().sockets.set(numberId, {
    sock: current,
    workspaceId: initial.workspaceId,
    numberId,
  });

  current.ev.on('creds.update', () => {
    void save().catch(() => {
      console.error('[comentaai] falha ao salvar sessão do WhatsApp');
    });
  });

  let pairingRequested = false;
  current.ev.on('connection.update', async (update) => {
    if (!isCurrent(numberId, current)) return;
    if (
      requestCode &&
      update.qr &&
      !pairingRequested &&
      !auth.state.creds.registered
    ) {
      pairingRequested = true;
      try {
        const code = await current.requestPairingCode(initial.phone);
        await getStore().transaction((db) => {
          if (!isCurrent(numberId, current)) return;
          const row = db.whatsappNumbers.find((item) => item.id === numberId);
          if (!row) return;
          row.pairingCode = code;
          row.status = 'pairing';
          row.lastError = null;
          row.updatedAt = nowIso();
        });
      } catch {
        pairingRequested = false;
        await getStore().transaction((db) => {
          if (!isCurrent(numberId, current)) return;
          const row = db.whatsappNumbers.find((item) => item.id === numberId);
          if (!row) return;
          row.status = 'disconnected';
          row.lastError = 'Não foi possível gerar o código de pareamento';
          row.updatedAt = nowIso();
        });
      }
    }

    if (update.connection === 'open') {
      runtime().attempts.delete(numberId);
      await save(true);
      await syncNumberGroups(current, numberId);
    }

    if (update.connection === 'close') {
      if (!isCurrent(numberId, current)) return;
      const status = (
        update.lastDisconnect?.error as { output?: { statusCode?: number } }
      )?.output?.statusCode;
      runtime().sockets.delete(numberId);
      const loggedOut = status === DisconnectReason.loggedOut;
      const registered =
        auth.state.creds.registered || Boolean(auth.state.creds.me);
      const restart = status === DisconnectReason.restartRequired;

      await getStore().transaction((db) => {
        const row = db.whatsappNumbers.find((item) => item.id === numberId);
        if (!row) return;
        if (loggedOut) {
          row.sessionEnc = null;
          row.pairingCode = null;
          row.status = 'disconnected';
          row.lastError = 'Sessão encerrada';
        } else if (restart || registered) {
          row.sessionEnc = encryptSecret(serializeSession(auth.snapshot()));
          row.status = 'disconnected';
          row.lastError = restart ? null : 'Conexão perdida. Reconectando…';
        } else {
          row.status = 'disconnected';
          row.pairingCode = null;
          row.lastError = 'Pareamento não concluído. Gere um novo código.';
        }
        row.updatedAt = nowIso();
      });

      if (!loggedOut && (restart || registered)) {
        scheduleReconnect(numberId, restart);
      }
    }
  });

  current.ev.on('group-participants.update', async (event) => {
    if (!isCurrent(numberId, current)) return;
    const group = groupsForNumber(numberId).find(
      (item) => item.waJid === event.id
    );
    if (!group) return;
    const stamp = nowIso();
    await getStore().transaction((db) => {
      if (!isCurrent(numberId, current)) return;
      for (const participant of event.participants) {
        const memberPhone = phoneFromJid(participant.phoneNumber || participant.id);
        if (!memberPhone) continue;
        if (event.action === 'add') {
          recordGroupJoin(db, { groupId: group.id, phone: memberPhone, now: stamp });
        }
        if (event.action === 'remove') {
          recordGroupLeave(db, { groupId: group.id, phone: memberPhone, now: stamp });
        }
      }
    });
    try {
      await syncGroup(current, numberId, group);
    } catch {
      /* The next event refreshes occupancy. */
    }
  });

  await current.connect();
}

export async function startPairing(
  workspaceId: string,
  phone: string,
  accountId: string
): Promise<void> {
  const number = getStore().read((db) =>
    numberInWorkspace(db, workspaceId, accountId)
  );
  if (!number || number.phone !== digitsOf(phone)) {
    throw new Error('Número não encontrado nesta conta');
  }
  runtime().attempts.delete(number.id);
  await openSocket(number.id, true);
}

export async function reconnectNumber(
  workspaceId: string,
  accountId: string
): Promise<void> {
  const number = getStore().read((db) =>
    numberInWorkspace(db, workspaceId, accountId)
  );
  if (!number?.sessionEnc) throw new Error('Gere um novo código de pareamento');
  await openSocket(number.id, false);
}

export async function restoreWhatsAppSessions(): Promise<void> {
  const bag = globalThis as typeof globalThis & {
    [GLOBAL_RESTORE]?: boolean;
  };
  if (bag[GLOBAL_RESTORE]) return;
  bag[GLOBAL_RESTORE] = true;
  const rows = getStore().read((db) =>
    (db.whatsappNumbers ?? []).filter(
      (item) => item.sessionEnc && item.accountId
    )
  );
  for (const row of rows) {
    try {
      await openSocket(row.id, false);
    } catch {
      scheduleReconnect(row.id);
    }
  }
}

export async function disconnectNumber(
  workspaceId: string,
  accountId: string
): Promise<void> {
  const number = getStore().read((db) =>
    numberInWorkspace(db, workspaceId, accountId)
  );
  if (!number) return;
  const live = runtime().sockets.get(number.id);
  clearTimer(number.id);
  runtime().sockets.delete(number.id);
  runtime().attempts.delete(number.id);
  if (live) {
    try {
      await Promise.race([
        live.sock.logout(),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch {
      try {
        live.sock.end(undefined);
      } catch {
        /* already closed */
      }
    }
  }
  await getStore().transaction((db) => {
    const row = db.whatsappNumbers.find((item) => item.id === number.id);
    if (!row) return;
    row.sessionEnc = null;
    row.pairingCode = null;
    row.status = 'disconnected';
    row.lastError = null;
    row.updatedAt = nowIso();
  });
}

export async function sendGroupPost(
  group: LaunchGroup,
  post: GroupPost
): Promise<void> {
  const number = numberForLaunch(group.workspaceId, group.launchId);
  if (!number || number.status !== 'connected') return;
  const live = runtime().sockets.get(number.id);
  if (!live) throw new Error('sessao_whatsapp');
  let jid = group.waJid;
  if (!jid) {
    const code = inviteCodeOf(group.inviteUrl);
    if (!code) throw new Error('grupo_sem_jid');
    const info = await live.sock.groupGetInviteInfo(code);
    jid = info.id;
    await getStore().transaction((db) => {
      bindGroupJid(db, group.id, jid!);
    });
  }
  if (post.mediaKind === 'image' && post.mediaUrl) {
    await live.sock.sendMessage(jid, {
      image: { url: post.mediaUrl },
      caption: post.body,
    });
  } else if (post.mediaKind === 'video' && post.mediaUrl) {
    await live.sock.sendMessage(jid, {
      video: { url: post.mediaUrl },
      caption: post.body,
    });
  } else if (post.mediaKind === 'audio' && post.mediaUrl) {
    await live.sock.sendMessage(jid, {
      audio: { url: post.mediaUrl },
      mimetype: 'audio/mp4',
    });
  } else if (post.mediaKind === 'file' && post.mediaUrl) {
    await live.sock.sendMessage(jid, {
      document: { url: post.mediaUrl },
      mimetype: 'application/octet-stream',
      fileName: post.body,
    });
  } else {
    await live.sock.sendMessage(jid, { text: post.body });
  }
}

export async function refreshWorkspaceOccupancy(
  workspaceId: string,
  accountId?: string
): Promise<void> {
  const live = [...runtime().sockets.values()].filter((item) => {
    if (item.workspaceId !== workspaceId) return false;
    if (!accountId) return true;
    return numberById(item.numberId)?.accountId === accountId;
  });
  for (const item of live) {
    await syncNumberGroups(item.sock, item.numberId);
  }
}
