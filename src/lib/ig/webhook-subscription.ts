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
    const subscribe = async (fields: string) => {
      const response = await fetch(
        `${host}/${settings.graphVersion || 'v23.0'}/${target}/subscribed_apps`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: new URLSearchParams({ subscribed_fields: fields }),
          signal: AbortSignal.timeout(10_000),
        }
      );
      const json = (await response.json()) as {
        success?: boolean;
        error?: { message?: string };
      };
      return { response, json, ok: response.ok && json.success !== false };
    };
    let result = await subscribe(
      instagram
        ? 'comments,live_comments,messages'
        : 'messages,messaging_postbacks,feed'
    );
    // Instagram events are selected in the Meta dashboard. Linking the Page
    // through feed enables them without requiring Messenger permissions.
    if (
      !result.ok &&
      !instagram &&
      result.json.error?.message?.includes('pages_messaging')
    ) {
      result = await subscribe('feed');
    }
    if (!result.ok) {
      throw new Error(
        result.json.error?.message || `Meta respondeu ${result.response.status}`
      );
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
