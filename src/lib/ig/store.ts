import fs from 'node:fs';
import path from 'node:path';

import type { Database } from './types';

export function emptyDatabase(): Database {
  return {
    version: 1,
    operators: [],
    settings: [],
    automations: [],
    events: [],
    gates: [],
    clicks: [],
    questions: [],
    posts: [],
    inboundMids: [],
  };
}

function migrate(raw: Partial<Database>): Database {
  const base = emptyDatabase();
  return {
    ...base,
    ...raw,
    version: 1,
    operators: raw.operators ?? [],
    settings: raw.settings ?? [],
    automations: raw.automations ?? [],
    events: raw.events ?? [],
    gates: raw.gates ?? [],
    clicks: raw.clicks ?? [],
    questions: raw.questions ?? [],
    posts: raw.posts ?? [],
    inboundMids: raw.inboundMids ?? [],
  };
}

export class IgStore {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private db: Database,
    private persist: (db: Database) => void = () => {},
    /**
     * Reload from the shared file before each read or write. Next.js
     * dev keeps a separate module copy for route handlers, so an
     * in-memory snapshot would miss signups and could overwrite the
     * file with that empty snapshot.
     */
    private reload?: () => Database,
    private lockDir?: string
  ) {}

  private refresh(): void {
    if (this.reload) this.db = this.reload();
  }

  read<T>(fn: (db: Database) => T): T {
    this.refresh();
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
   * The file is re-read first so another instance's write is visible.
   */
  transaction<T>(fn: (db: Database) => Promise<T> | T): Promise<T> {
    const run = this.queue.then(async () => {
      const release = await this.acquireLock();
      try {
        this.refresh();
        const result = await fn(this.db);
        this.persist(this.db);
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
      db = migrate(
        JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Database>
      );
    } catch (error) {
      console.error('[comentaai] database unreadable, starting empty:', error);
      db = emptyDatabase();
    }
  }

  const reload = (): Database => {
    if (!fs.existsSync(file)) return emptyDatabase();
    return migrate(
      JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Database>
    );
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

const GLOBAL_KEY = '__comentaaiStoreV1';

export function getStore(): IgStore {
  const bag = globalThis as typeof globalThis & {
    [GLOBAL_KEY]?: IgStore;
  };
  if (!bag[GLOBAL_KEY]) {
    const dir =
      process.env.IG_DATA_DIR || path.join(process.cwd(), 'data', 'ig');
    bag[GLOBAL_KEY] = openFileStore(dir);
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
