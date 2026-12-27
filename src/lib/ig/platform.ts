import type { Database } from './types';

/** The first account created in the installation is its general administrator. */
export function canChangePlatformName(db: Database, operatorId: string): boolean {
  const first = db.operators
    .slice()
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
        a.id.localeCompare(b.id)
    )[0];
  return Boolean(first && first.id === operatorId && first.role === 'admin');
}
