import { PrismaClient } from '@prisma/client';

import { restoreInitialData } from '../deploy/initial-data.mjs';
import { importJsonDatabase } from '../src/lib/ig/prisma-store';
import { decryptSecret } from '../src/lib/ig/secrets';

function verifySecrets(value: unknown, key = ''): void {
  if (Array.isArray(value)) {
    for (const item of value) verifySecrets(item);
  } else if (value && typeof value === 'object') {
    for (const [name, item] of Object.entries(value)) verifySecrets(item, name);
  } else if (key.endsWith('Enc') && typeof value === 'string' && value) {
    decryptSecret(value);
  }
}

async function main() {
  const client = new PrismaClient();
  try {
    const result = await restoreInitialData({
      payload: process.env.COMENTAAI_INITIAL_DATA || '',
      key: process.env.IG_DATA_KEY || '',
      required: process.env.COMENTAAI_REQUIRE_INITIAL_DATA === '1',
      isEmpty: async () => {
        const counts = await Promise.all([
          client.operator.count(),
          client.workspace.count(),
          client.account.count(),
        ]);
        if (counts[0] > 0) return false;
        if (counts.some((count) => count > 0)) {
          throw new Error('O banco contém dados sem usuários.');
        }
        return true;
      },
      importData: async (data: unknown) => {
        verifySecrets(data);
        await importJsonDatabase(data);
      },
    });

    const [operators, workspaces, accounts] = await Promise.all([
      client.operator.count(),
      client.workspace.count(),
      client.account.findMany({
        select: { accessTokenEnc: true, appSecretEnc: true },
      }),
    ]);
    verifySecrets(accounts);
    console.log(
      `[comentaai] dados iniciais: ${result}; usuários=${operators}; workspaces=${workspaces}; contas=${accounts.length}`
    );
  } finally {
    await client.$disconnect();
  }
}

main().catch(() => {
  console.error('[comentaai] falha ao preparar os dados iniciais. Aplicativo não iniciado.');
  process.exit(1);
});
