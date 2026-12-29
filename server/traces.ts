import { randomUUID } from 'node:crypto';
import { blockName, field, hasError, hasWarning, list, millis, text, actionsOf, trackingsOf } from '../shared/trace.js';
import type { TracePage, TraceSummary } from '../shared/types.js';
import type { Db } from './db.js';
import { ensureSchema, RETENTION_DAYS } from './schema.js';

export function summarize(body: unknown): Omit<TraceSummary, 'id' | 'receivedAt' | 'botId'> {
    const trace = Array.isArray(body) ? body[0] : body;
    const states = list(field(trace, 'states'));
    const user = text(field(trace, 'user')).slice(0, 300);
    const blocks = states.slice(0, 200).map((state) => ({
        name: blockName(state).slice(0, 200),
        elapsedMs: millis(field(state, 'elapsedMilliseconds')),
        error: hasError(state) || actionsOf(state).some(({ action }) => hasError(action)),
        warning: hasWarning(state) || actionsOf(state).some(({ action }) => hasWarning(action)),
        trackings: trackingsOf(state),
    }));
    const traceActions = actionsOf(trace);
    return {
        user,
        channel: user.includes('@') ? user.slice(user.lastIndexOf('@') + 1).split('/')[0] : '',
        input: text(field(trace, 'input')).slice(0, 500),
        elapsedMs: millis(field(trace, 'elapsedMilliseconds')),
        error: hasError(trace) || traceActions.some(({ action }) => hasError(action)) || blocks.some((b) => b.error),
        warning:
            hasWarning(trace) || traceActions.some(({ action }) => hasWarning(action)) || blocks.some((b) => b.warning),
        actionCount: traceActions.length,
        trackings: trackingsOf(trace),
        blocks,
    };
}

export async function saveTrace(db: Db, botId: string, raw: string, body: unknown): Promise<string> {
    await ensureSchema(db);
    const id = randomUUID();
    const s = summarize(body);
    const clean = (v: string) => v.replaceAll('\u0000', '');
    await db.query(
        `INSERT INTO traces (id, bot_id, user_id, channel, has_error, summary, payload)
          VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, botId, clean(s.user), clean(s.channel), s.error, clean(JSON.stringify(s)), clean(raw)],
    );
    return id;
}

export interface TraceFilter {
    user?: string;
    channel?: string;
    from?: Date;
    to?: Date;
    errorsOnly?: boolean;
    before?: { at: Date; id: string };
    after?: { at: Date; id?: string };
}

export async function listTraces(db: Db, botIds: string | string[], filter: TraceFilter, limit = 50): Promise<TracePage> {
    await ensureSchema(db);
    const params: unknown[] = [[botIds].flat()];
    const where = ['bot_id = ANY($1)', `received_at >= now() - interval '${RETENTION_DAYS} days'`];
    const p = (value: unknown) => `$${params.push(value)}`;

    if (filter.user) where.push(`user_id ILIKE ${p(`%${filter.user.replace(/[\\%_]/g, '\\$&')}%`)}`);
    if (filter.channel) where.push(`channel = ${p(filter.channel)}`);
    if (filter.from) where.push(`received_at >= ${p(filter.from.toISOString())}`);
    if (filter.to) where.push(`received_at <= ${p(filter.to.toISOString())}`);
    if (filter.errorsOnly) where.push('has_error');
    if (filter.before) {
        where.push(`(received_at, id) < (${p(filter.before.at.toISOString())}, ${p(filter.before.id)})`);
    }
    if (filter.after?.id) {
        where.push(`(received_at, id) > (${p(filter.after.at.toISOString())}, ${p(filter.after.id)})`);
    } else if (filter.after) {
        where.push(`received_at >= ${p(filter.after.at.toISOString())}`);
    }

    const order = filter.after ? 'ASC' : 'DESC';
    const { rows } = await db.query<{ id: string; bot_id: string; received_at: Date; summary: string }>(
        `SELECT id, bot_id, received_at, summary FROM traces WHERE ${where.join(' AND ')}
          ORDER BY received_at ${order}, id ${order} LIMIT ${p(limit + 1)}`,
        params,
    );
    return {
        hasMore: rows.length > limit,
        items: rows.slice(0, limit).map((row) => ({
            ...(JSON.parse(row.summary) as Omit<TraceSummary, 'id' | 'receivedAt' | 'botId'>),
            id: row.id,
            botId: row.bot_id,
            receivedAt: new Date(row.received_at).toISOString(),
        })),
    };
}

export async function getPayload(db: Db, botId: string, id: string, at: Date): Promise<string | null> {
    await ensureSchema(db);
    const { rows } = await db.query<{ payload: string }>(
        `SELECT payload FROM traces WHERE bot_id = $1 AND id = $2 AND received_at = $3
          AND received_at >= now() - interval '${RETENTION_DAYS} days'`,
        [botId, id, at.toISOString()],
    );
    return rows[0]?.payload ?? null;
}
