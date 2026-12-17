import type { Database } from './types';

export type PanelStats = {
  dmsSent: number;
  peopleReached: number;
  clicks: number;
  automationsOn: number;
};

export function panelStats(db: Database, accountId: string): PanelStats {
  const automations = db.automations.filter(
    (item) => item.accountId === accountId
  );
  const settings = db.settings.find((item) => item.id === accountId);
  const people = new Set(
    db.events
      .filter(
        (event) =>
          event.accountId === accountId &&
          (event.outcome === 'sent' || event.outcome === 'gate')
      )
      .map((event) => event.commenterId)
  );
  return {
    dmsSent: automations.reduce((sum, item) => sum + item.dmsSent, 0),
    peopleReached: people.size + (settings?.baselineReached ?? 0),
    clicks: automations.reduce((sum, item) => sum + item.clicks, 0),
    automationsOn: automations.filter((item) => item.enabled).length,
  };
}
