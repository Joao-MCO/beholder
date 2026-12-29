import type { Db } from './db.js';
import { HttpError } from './env.js';
import { ensureSchema } from './schema.js';

export const DEFAULT_TRACING_HOURS = 8;
const HOUR_CHOICES = [0, 1, 4, 8, 24];
const LEASE = '10 minutes';
const BOTS_PER_BATCH = 5;

export function validHours(value: unknown): number {
    if (value === undefined) return DEFAULT_TRACING_HOURS;
    if (typeof value === 'number' && HOUR_CHOICES.includes(value)) return value;
    throw new HttpError(400, 'Prazo inválido');
}

export async function clearExpiry(db: Db, botId: string): Promise<void> {
    await ensureSchema(db);
    await db.query('DELETE FROM tracing_expiry WHERE bot_id = $1', [botId]);
}

export async function scheduleExpiry(db: Db, botId: string, hours: number): Promise<void> {
    if (!hours) return clearExpiry(db, botId);
    await ensureSchema(db);
    await db.query(
        `INSERT INTO tracing_expiry (bot_id, expires_at) VALUES ($1, now() + make_interval(hours => $2))
         ON CONFLICT (bot_id) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
        [botId, hours],
    );
}

export async function expiryOf(db: Db, botId: string): Promise<string | null> {
    await ensureSchema(db);
    const { rows } = await db.query<{ expires_at: Date }>('SELECT expires_at FROM tracing_expiry WHERE bot_id = $1', [
        botId,
    ]);
    return rows[0] ? new Date(rows[0].expires_at).toISOString() : null;
}

async function claimOverdue(db: Db) {
    await ensureSchema(db);
    const { rows } = await db.query<{ bot_id: string; expires_at: Date }>(
        `UPDATE tracing_expiry SET expires_at = now() + interval '${LEASE}'
         WHERE expires_at <= now() RETURNING bot_id, expires_at`,
    );
    return rows.map((row) => ({ botId: row.bot_id, lease: new Date(row.expires_at).toISOString() }));
}

export async function expireTracing(db: Db, disable: (botId: string) => Promise<unknown>) {
    const claimed = await claimOverdue(db);
    const disabled: string[] = [];
    const failed: string[] = [];
    const expireOne = async ({ botId, lease }: (typeof claimed)[number]) => {
        try {
            await disable(botId);
            await db.query('DELETE FROM tracing_expiry WHERE bot_id = $1 AND expires_at = $2', [botId, lease]);
            disabled.push(botId);
        } catch {
            failed.push(botId);
        }
    };
    for (let start = 0; start < claimed.length; start += BOTS_PER_BATCH) {
        await Promise.all(claimed.slice(start, start + BOTS_PER_BATCH).map(expireOne));
    }
    return { disabled, failed };
}
