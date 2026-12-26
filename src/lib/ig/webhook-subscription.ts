import { decryptSecret } from './secrets';
import type { IgStore } from './store';

export async function subscribeAccountWebhook(
  store: IgStore,
  accountId: string
): Promise<void> {
  const settings = store.read((db) =>
    db.settings.find((item) => item.id === accountId)
  );
  if (!settings || settings.sandbox || settings.archivedAt || !settings.accessTokenEnc)
    return;

  let error: string | null = null;
  try {
    const token = decryptSecret(settings.accessTokenEnc);
    const instagram = settings.loginHost === 'instagram';
    const target = instagram ? settings.igUserId : settings.pageId;
    if (!target) throw new Error('Página do Facebook não informada');
    const host = instagram
      ? 'https://graph.instagram.com'
      : 'https://graph.facebook.com';
    const body = new URLSearchParams({
      subscribed_fields: instagram
        ? 'comments,live_comments,messages'
        : 'messages,messaging_postbacks,feed',
    });
    const response = await fetch(
      `${host}/${settings.graphVersion || 'v23.0'}/${target}/subscribed_apps`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
        signal: AbortSignal.timeout(10_000),
      }
    );
    const json = (await response.json()) as {
      success?: boolean;
      error?: { message?: string };
    };
    if (!response.ok || json.success === false) {
      throw new Error(json.error?.message || `Meta respondeu ${response.status}`);
    }
  } catch (err) {
    error =
      err instanceof Error
        ? err.message.slice(0, 180)
        : 'Falha ao ativar recebimento de eventos';
  }

  await store.transaction((db) => {
    const row = db.settings.find((item) => item.id === accountId);
    if (!row || row.archivedAt) return;
    row.webhookStatus = error ? 'failed' : 'subscribed';
    row.webhookError = error;
  });
}
