import fs from 'node:fs';
import path from 'node:path';

import { DEFAULT_PLATFORM_NAME, migrateDatabase } from './migrate';
import type { Database } from './types';

export { DEFAULT_PLATFORM_NAME };

export function emptyDatabase(): Database {
  return {
    version: 1,
    platformName: DEFAULT_PLATFORM_NAME,
    operators: [],
    workspaces: [],
    members: [],
    settings: [],
    automations: [],
    events: [],
    gates: [],
    agentThreads: [],
    clicks: [],
    questions: [],
    posts: [],
    inboundMids: [],
    invites: [],
    passwordResets: [],
    contacts: [],
    contactEvents: [],
    launches: [],
    launchGroups: [],
    launchEntries: [],
    groupPosts: [],
    groupSends: [],
    conversations: [],
    messages: [],
    notes: [],
    whatsappNumbers: [],
    groupMembers: [],
  };
}

export class IgStore {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private db: Database,
    private persist: (db: Database) => void | Promise<void> = () => {},
    /**
     * Reload before each write. Next.js may keep separate module copies,
     * and Postgres needs a fresh snapshot per transaction.
     */
    private reload?: () => Database | Promise<Database>,
    private lockDir?: string
  ) {}

  private async refresh(): Promise<void> {
    if (this.reload) this.db = await this.reload();
  }

  async ready(): Promise<void> {
    const run = this.queue.then(() => this.refresh());
    this.queue = run.catch(() => undefined);
    await run;
  }

  read<T>(fn: (db: Database) => T): T {
    if (this.reload) {
      const next = this.reload();
      // File store reloads synchronously. Prisma returns a Promise and
      // keeps the last snapshot for soft reads until the next transaction.
      if (next && typeof (next as Promise<Database>).then !== 'function') {
        this.db = next as Database;
      }
    }
    return fn(this.db);
  }

  private async acquireLock(): Promise<() => void> {
    if (!this.lockDir) return () => {};
    fs.mkdirSync(this.lockDir, { recursive: true });
    const lock = path.join(this.lockDir, '.lock');
    const started = Date.now();
    for (;;) {
      try {
        fs.mkdirSync(lock);
        return () => {
          try {
            fs.rmdirSync(lock);
          } catch {
            /* another recovery already removed it */
          }
        };
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'EEXIST') throw error;
        try {
          const age = Date.now() - fs.statSync(lock).mtimeMs;
          if (age > 15_000) fs.rmdirSync(lock);
        } catch {
          /* the holder released it between stat and rmdir */
        }
        if (Date.now() - started > 8_000) {
          throw new Error('ig store lock timeout');
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
  }

  /**
   * Serializes mutations, including ones that await the Graph API,
   * so the same comment cannot be reserved twice in this process.
   */
  transaction<T>(fn: (db: Database) => Promise<T> | T): Promise<T> {
    const run = this.queue.then(async () => {
      const release = await this.acquireLock();
      try {
        await this.refresh();
        const result = await fn(this.db);
        await this.persist(this.db);
        return result;
      } finally {
        release();
      }
    });
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }
}

export function openFileStore(dir: string): IgStore {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'db.json');
  let db = emptyDatabase();
  if (fs.existsSync(file)) {
    try {
      db = migrateDatabase(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      throw new Error(
        '[comentaai] Não foi possível ler o banco de dados em arquivo. O arquivo original foi preservado.'
      );
    }
  }

  const reload = (): Database => {
    if (!fs.existsSync(file)) return emptyDatabase();
    return migrateDatabase(JSON.parse(fs.readFileSync(file, 'utf8')));
  };

  return new IgStore(
    db,
    (current) => {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(current), { mode: 0o600 });
      fs.renameSync(tmp, file);
    },
    reload,
    dir
  );
}

const GLOBAL_KEY = '__comentaaiStoreV9';

export function getStore(): IgStore {
  const bag = globalThis as typeof globalThis & {
    [GLOBAL_KEY]?: IgStore;
  };
  if (!bag[GLOBAL_KEY]) {
    if (process.env.DATABASE_URL) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { openPrismaStore } = require('./prisma-store') as typeof import('./prisma-store');
      bag[GLOBAL_KEY] = openPrismaStore();
    } else {
      const dir =
        process.env.IG_DATA_DIR || path.join(process.cwd(), 'data', 'ig');
      bag[GLOBAL_KEY] = openFileStore(dir);
    }
  }
  return bag[GLOBAL_KEY];
}

/** Tests and the dev server must not share a process-wide store. */
export function resetStoreForTests(): void {
  const bag = globalThis as typeof globalThis & {
    [GLOBAL_KEY]?: IgStore;
  };
  delete bag[GLOBAL_KEY];
}
