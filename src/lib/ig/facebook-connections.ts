import crypto from 'node:crypto';

import { encryptSecret } from './secrets';
import type { Database } from './types';

export function saveFacebookConnection(
  db: Database,
  input: {
    operatorId: string;
    workspaceIds: string[];
    userToken?: string;
    expiresAt?: string;
    now: string;
  }
): void {
  if (!input.userToken) return;
  db.facebookConnections = db.facebookConnections ?? [];
  for (const workspaceId of new Set(input.workspaceIds)) {
    const existing = db.facebookConnections.find(
      (item) =>
        item.operatorId === input.operatorId &&
        item.workspaceId === workspaceId
    );
    const values = {
      accessTokenEnc: encryptSecret(input.userToken),
      expiresAt:
        input.expiresAt ||
        new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      updatedAt: input.now,
    };
    if (existing) Object.assign(existing, values);
    else
      db.facebookConnections.push({
        id: crypto.randomUUID(),
        operatorId: input.operatorId,
        workspaceId,
        createdAt: input.now,
        ...values,
      });
  }
}
