import { publishDuePosts } from './pipeline';
import type { IgStore } from './store';
import type { IgMessagingClient, Settings } from './types';

export async function publishInstallation(
  store: IgStore,
  resolve: (settings: Settings) => {
    client: IgMessagingClient;
    hasCredentials: boolean;
  },
  now = new Date()
): Promise<{ operatorId: string; accountId: string; published: number; failed: number }[]> {
  const rows = store.read((db) =>
    db.settings.filter((item) => !item.archivedAt)
  );
  const results = [];
  for (const settings of rows) {
    const { client, hasCredentials } = resolve(settings);
    const result = await publishDuePosts(
      store,
      settings.operatorId,
      client,
      hasCredentials,
      now,
      settings.id
    );
    results.push({
      operatorId: settings.operatorId,
      accountId: settings.id,
      ...result,
    });
  }
  return results;
}
