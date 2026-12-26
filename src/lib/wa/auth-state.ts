import {
  BufferJSON,
  initAuthCreds,
  type AuthenticationCreds,
  type AuthenticationState,
  type SignalDataSet,
  type SignalDataTypeMap,
} from '@whiskeysockets/baileys';

type StoredSession = {
  creds: AuthenticationCreds;
  keys: Record<string, Record<string, unknown>>;
};

export function parseSession(raw: string | null): StoredSession {
  if (!raw) {
    return { creds: initAuthCreds(), keys: {} };
  }
  try {
    const parsed = JSON.parse(raw, BufferJSON.reviver) as StoredSession;
    if (!parsed?.creds) return { creds: initAuthCreds(), keys: {} };
    return { creds: parsed.creds, keys: parsed.keys ?? {} };
  } catch {
    return { creds: initAuthCreds(), keys: {} };
  }
}

export function serializeSession(session: StoredSession): string {
  return JSON.stringify(session, BufferJSON.replacer);
}

export function authStateFromSession(
  session: StoredSession,
  onKeysChanged?: () => Promise<void>
): {
  state: AuthenticationState;
  snapshot: () => StoredSession;
} {
  const keys = session.keys;
  const state: AuthenticationState = {
    creds: session.creds,
    keys: {
      get: async (type, ids) => {
        const bucket = keys[type] ?? {};
        const result: { [id: string]: SignalDataTypeMap[typeof type] } = {};
        for (const id of ids) {
          const value = bucket[id];
          if (value) {
            result[id] = value as SignalDataTypeMap[typeof type];
          }
        }
        return result;
      },
      set: async (data: SignalDataSet) => {
        for (const type of Object.keys(data) as (keyof SignalDataSet)[]) {
          const entries = data[type];
          if (!entries) continue;
          keys[type] = keys[type] ?? {};
          for (const id of Object.keys(entries)) {
            const value = entries[id];
            if (value) keys[type]![id] = value;
            else delete keys[type]![id];
          }
        }
        if (onKeysChanged) await onKeysChanged();
      },
    },
  };
  return {
    state,
    snapshot: () => ({ creds: state.creds, keys }),
  };
}
