import type { Db } from './db.js';

export const RETENTION_DAYS = 7;
export const STORAGE_LIMIT_MB = 800;
const DAYS_AHEAD = 7;
const DAY_MS = 86_400_000;

const TABLES = [
    `CREATE TABLE IF NOT EXISTS traces (
          id uuid NOT NULL,
          received_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
          bot_id text NOT NULL,
          user_id text NOT NULL,
          channel text NOT NULL,
          has_error boolean NOT NULL,
          summary text NOT NULL,
          payload text NOT NULL,
          PRIMARY KEY (received_at, id)
      ) PARTITION BY RANGE (received_at)`,
    `CREATE INDEX IF NOT EXISTS traces_bot_idx ON traces (bot_id, received_at DESC, id DESC)`,
    `CREATE INDEX IF NOT EXISTS traces_user_idx ON traces (bot_id, user_id, received_at DESC)`,
    `CREATE TABLE IF NOT EXISTS bots (
          bot_id text PRIMARY KEY,
          name text NOT NULL,
          tenant text NOT NULL,
          authorization_key text NOT NULL
      )`,
    `ALTER TABLE bots ADD COLUMN IF NOT EXISTS router_id text`,
    `ALTER TABLE bots ADD COLUMN IF NOT EXISTS environment text`,
    `CREATE TABLE IF NOT EXISTS tracing_expiry (bot_id text PRIMARY KEY, expires_at timestamptz(3) NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS login_failures (ip text NOT NULL, at timestamptz NOT NULL DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS tracing_backup (
          bot_id text NOT NULL,
          version text NOT NULL,
          original text NOT NULL,
          PRIMARY KEY (bot_id, version)
      )`,
];

const day = (date: Date) => date.toISOString().slice(0, 10);
const partitionName = (date: Date) => `traces_${day(date).replaceAll('-', '')}`;

async function createSchema(db: Db, now: Date) {
    for (const sql of TABLES) await db.query(sql);
    for (let i = -1; i <= DAYS_AHEAD; i++) {
        const from = new Date(now.getTime() + i * DAY_MS);
        const to = new Date(from.getTime() + DAY_MS);
        await db.query(
            `CREATE TABLE IF NOT EXISTS ${partitionName(from)} PARTITION OF traces
              FOR VALUES FROM ('${day(from)}T00:00:00Z') TO ('${day(to)}T00:00:00Z')`,
        );
    }
}

const ready = new WeakMap<Db, { day: string; done: Promise<void> }>();

export function ensureSchema(db: Db, now = new Date()): Promise<void> {
    const current = ready.get(db);
    if (current?.day === day(now)) return current.done;
    const done = createSchema(db, now).catch(() => createSchema(db, now));
    ready.set(db, { day: day(now), done });
    done.catch(() => ready.delete(db));
    return done;
}

export async function usedMb(db: Db): Promise<number> {
    const { rows } = await db.query<{ bytes: string }>('SELECT pg_database_size(current_database()) AS bytes');
    return Math.round(Number(rows[0].bytes) / 1024 / 1024);
}

export async function cleanup(db: Db, now = new Date(), limitMb = STORAGE_LIMIT_MB): Promise<string[]> {
    await ensureSchema(db, now);
    const { rows } = await db.query<{ name: string }>(
        `SELECT c.relname AS name FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
          WHERE i.inhparent = 'traces'::regclass ORDER BY c.relname`,
    );
    const oldestKept = partitionName(new Date(now.getTime() - RETENTION_DAYS * DAY_MS));
    const today = partitionName(now);
    const dropped: string[] = [];
    for (const { name } of rows) {
        if (!/^traces_\d{8}$/.test(name)) continue;
        const expired = name < oldestKept;
        const full = !expired && name < today && (await usedMb(db)) > limitMb;
        if (!expired && !full) continue;
        await db.query(`DROP TABLE IF EXISTS ${name}`);
        dropped.push(name);
    }
    await db.query(`DELETE FROM login_failures WHERE at < now() - interval '1 day'`);
    return dropped;
}
