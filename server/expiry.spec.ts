import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from './db';
import { clearExpiry, expireTracing, expiryOf, scheduleExpiry, validHours } from './expiry';
import { ensureSchema } from './schema';

let db: Db;
const overdue = () => db.query(`UPDATE tracing_expiry SET expires_at = now() - interval '1 minute'`);
const hoursAhead = async (botId: string) => (Date.parse((await expiryOf(db, botId))!) - Date.now()) / 3_600_000;

beforeEach(async () => {
    db = new PGlite() as unknown as Db;
    await ensureSchema(db);
});

describe('tracing deadline', () => {
    it('defaults to eight hours and accepts only the offered choices', () => {
        expect(validHours(undefined)).toBe(8);
        expect(validHours(0)).toBe(0);
        expect(validHours(24)).toBe(24);
        expect(() => validHours(3)).toThrow();
        expect(() => validHours('8')).toThrow();
    });

    it('is stored, renewed and removed', async () => {
        await scheduleExpiry(db, 'bot', 1);
        expect(await hoursAhead('bot')).toBeCloseTo(1, 1);
        await scheduleExpiry(db, 'bot', 4);
        expect(await hoursAhead('bot')).toBeCloseTo(4, 1);
        await scheduleExpiry(db, 'bot', 0);
        expect(await expiryOf(db, 'bot')).toBeNull();
        await scheduleExpiry(db, 'bot', 1);
        await clearExpiry(db, 'bot');
        expect(await expiryOf(db, 'bot')).toBeNull();
    });

    it('turns off each overdue bot exactly once and leaves the others', async () => {
        await scheduleExpiry(db, 'vencido', 1);
        await overdue();
        await scheduleExpiry(db, 'no-prazo', 1);
        const disable = vi.fn(async () => undefined);

        const runs = await Promise.all([expireTracing(db, disable), expireTracing(db, disable)]);

        expect(disable.mock.calls).toEqual([['vencido']]);
        expect(runs.flatMap((run) => run.disabled)).toEqual(['vencido']);
        expect(await expiryOf(db, 'vencido')).toBeNull();
        expect(await expiryOf(db, 'no-prazo')).not.toBeNull();
    });

    it('keeps the deadline when turning off fails, to try again later', async () => {
        await scheduleExpiry(db, 'bot', 1);
        await overdue();

        const run = await expireTracing(db, async () => {
            throw new Error('refused');
        });

        expect(run).toEqual({ disabled: [], failed: ['bot'] });
        expect(await expiryOf(db, 'bot')).not.toBeNull();
    });

    it('does not erase a deadline renewed while turning off', async () => {
        await scheduleExpiry(db, 'bot', 1);
        await overdue();

        await expireTracing(db, async () => scheduleExpiry(db, 'bot', 4));

        expect(await hoursAhead('bot')).toBeCloseTo(4, 1);
    });
});
