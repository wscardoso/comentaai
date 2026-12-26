import fs from 'node:fs';
import path from 'node:path';

import { importJsonDatabase } from '../src/lib/ig/prisma-store';

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL before importing.');
  }
  const args = process.argv.slice(2);
  const file =
    args.find((arg) => !arg.startsWith('--')) ||
    path.join(process.cwd(), 'data', 'ig', 'db.json');
  if (!fs.existsSync(file)) {
    throw new Error(`File not found: ${file}`);
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  await importJsonDatabase(raw, { replace: args.includes('--replace') });
  console.log(`Imported ${file} into PostgreSQL.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
