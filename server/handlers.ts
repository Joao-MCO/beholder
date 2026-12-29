import { isObject } from '../shared/trace.js';
import { login, logoutCookie, requireSession } from './auth.js';
import { blipConfig, blipContact, type BotConnector, type ContactConnector } from './blip.js';
import { botExists, createBot, deleteBot, findBot, listBots, subBotIds, updateBot } from './bots.js';
import { contactOperation } from './contact.js';
import { getDb } from './db.js';
import { clearExpiry, expireTracing, expiryOf, scheduleExpiry, validHours } from './expiry.js';
import { botIdFromToken, env, HttpError, safeEqual, traceTarget } from './env.js';
import { cleanup, STORAGE_LIMIT_MB, usedMb, ensureSchema } from './schema.js';
import { blockErrors, getPayload, listTraces, saveTrace, type TraceFilter } from './traces.js';
import { disableTracing, enableTracing, forEachBot, tracingStatus } from './tracing.js';

export const MAX_BODY_BYTES = 4_500_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, init?: ResponseInit) => {
    const response = Response.json(body, init);
    response.headers.set('Cache-Control', 'no-store');
    return response;
};

function handler(methods: string[], run: (request: Request) => Promise<Response>) {
    return async (request: Request): Promise<Response> => {
        try {
            if (!methods.includes(request.method)) throw new HttpError(405, 'Método não permitido');
            return await run(request);
        } catch (error) {
            if (error instanceof HttpError) return json({ error: error.message }, { status: error.status });
            console.error('Erro interno:', error instanceof Error ? error.name : typeof error);
            return json({ error: 'Erro interno' }, { status: 500 });
        }
    };
}

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
        throw new HttpError(415, 'Envie application/json');
    }
    const body: unknown = await request.json().catch(() => null);
    if (!isObject(body)) throw new HttpError(400, 'Corpo inválido');
    return body;
}

export const ingest = handler(['POST'], async (request) => {
    const token = new URL(request.url).pathname.split('/').pop() ?? '';
    const botId = botIdFromToken(token);
    if (!botId) throw new HttpError(404, 'Não encontrado');
    if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw new HttpError(413, 'Trace muito grande');
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) throw new HttpError(413, 'Trace muito grande');
    let body: unknown;
    try {
        body = JSON.parse(raw);
    } catch {
        throw new HttpError(400, 'JSON inválido');
    }
    if (!(await botExists(getDb(), botId))) throw new HttpError(404, 'Não encontrado');
    await saveTrace(getDb(), botId, raw, body);
    return new Response(null, { status: 204 });
});

export const session = handler(['GET', 'POST', 'DELETE'], async (request) => {
    if (request.method === 'GET') {
        requireSession(request);
        return json({ ok: true });
    }
    if (request.method === 'DELETE') {
        return json({ ok: true }, { headers: { 'Set-Cookie': logoutCookie() } });
    }
    const { password } = await jsonBody(request);
    const address = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
    const cookie = await login(getDb(), address, typeof password === 'string' ? password : '');
    return json({ ok: true }, { headers: { 'Set-Cookie': cookie } });
});

function botParam(request: Request): string {
    const botId = new URL(request.url).searchParams.get('bot');
    if (!botId) throw new HttpError(400, 'Informe o bot');
    return botId;
}

export const botsHandler = (connect: BotConnector) =>
    handler(['GET', 'POST', 'PUT', 'DELETE'], async (request) => {
        requireSession(request);
        if (request.method === 'GET') {
            const routerId = new URL(request.url).searchParams.get('suggest');
            if (!routerId) return json(await listBots(getDb()));
            return json(await connect(await findBot(getDb(), routerId)).services(routerId));
        }
        if (request.method === 'POST') {
            await createBot(getDb(), await jsonBody(request), connect);
            return json({ ok: true }, { status: 201 });
        }
        if (request.method === 'PUT') {
            await updateBot(getDb(), botParam(request), await jsonBody(request), connect);
            return json({ ok: true });
        }
        const isForced = new URL(request.url).searchParams.get('force') === '1';
        await deleteBot(getDb(), botParam(request), connect, isForced);
        return new Response(null, { status: 204 });
    });

export const bots = botsHandler(blipConfig);

async function traceSources(request: Request): Promise<string[]> {
    const params = new URL(request.url).searchParams;
    const routerId = params.get('router');
    if (!routerId) return [botParam(request)];
    const sources = [routerId, ...(await subBotIds(getDb(), routerId))];
    const chosen = params.get('bot');
    if (!chosen) return sources;
    if (!sources.includes(chosen)) throw new HttpError(400, 'Bot fora deste roteador');
    return [chosen];
}

function date(value: string | null): Date | undefined {
    if (!value) return undefined;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) throw new HttpError(400, 'Data inválida');
    return parsed;
}

function uuid(value: string | null): string | undefined {
    if (!value) return undefined;
    if (!UUID.test(value)) throw new HttpError(400, 'Identificador inválido');
    return value;
}

const MIN_SEARCH_LENGTH = 3;

function searchText(value: string | null): string | undefined {
    if (!value) return undefined;
    if (value.length < MIN_SEARCH_LENGTH) throw new HttpError(400, 'Busque com pelo menos 3 caracteres');
    return value;
}

export const traces = handler(['GET'], async (request) => {
    requireSession(request);
    const q = new URL(request.url).searchParams;
    const beforeAt = date(q.get('beforeAt'));
    const beforeId = uuid(q.get('beforeId'));
    const afterAt = date(q.get('afterAt'));
    const filter: TraceFilter = {
        user: q.get('user') ?? undefined,
        channel: q.get('channel') ?? undefined,
        from: date(q.get('from')),
        to: date(q.get('to')),
        errorsOnly: q.get('errors') === '1',
        block: q.get('block') ?? undefined,
        text: searchText(q.get('text')),
        before: beforeAt && beforeId ? { at: beforeAt, id: beforeId } : undefined,
        after: afterAt ? { at: afterAt, id: uuid(q.get('afterId')) } : undefined,
    };
    return json(await listTraces(getDb(), await traceSources(request), filter));
});

export const blockErrorsHandler = handler(['GET'], async (request) => {
    requireSession(request);
    const q = new URL(request.url).searchParams;
    const range = { from: date(q.get('from')), to: date(q.get('to')) };
    return json(await blockErrors(getDb(), await traceSources(request), range));
});

export const trace = handler(['GET'], async (request) => {
    requireSession(request);
    const q = new URL(request.url).searchParams;
    const id = uuid(q.get('id'));
    const at = date(q.get('at'));
    if (!id || !at) throw new HttpError(400, 'Informe id e at');
    const payload = await getPayload(getDb(), botParam(request), id, at);
    if (payload === null) throw new HttpError(404, 'Trace não encontrado ou expirado');
    return new Response(payload, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
});

export const contactHandler = (connect: ContactConnector) =>
    handler(['POST'], async (request) => {
        requireSession(request);
        const body = await jsonBody(request);
        const [botId, id, at] = [body.bot, body.id, body.at].map((value) => (typeof value === 'string' ? value : ''));
        const receivedAt = date(at);
        if (!botId || !uuid(id) || !receivedAt) throw new HttpError(400, 'Informe bot, id e at');
        return json(await contactOperation(getDb(), connect, body, { botId, id, at: receivedAt }));
    });

export const contact = contactHandler(blipContact);

function requireCronSecret(request: Request): void {
    if (!safeEqual(request.headers.get('authorization') ?? '', `Bearer ${env('CRON_SECRET')}`)) {
        throw new HttpError(401, 'Não autorizado');
    }
}

async function enabledFlag(body: Record<string, unknown>): Promise<boolean> {
    if (typeof body.enabled !== 'boolean') throw new HttpError(400, 'Informe enabled');
    return body.enabled;
}

interface TracingChange {
    enabled: boolean;
    hours: number;
}

async function tracingChange(body: Record<string, unknown>): Promise<TracingChange> {
    const enabled = await enabledFlag(body);
    return { enabled, hours: enabled ? validHours(body.hours) : 0 };
}

async function botTracing(connect: BotConnector, botId: string, change?: TracingChange) {
    const store = connect(await findBot(getDb(), botId));
    const target = traceTarget(botId);
    if (change?.enabled) {
        await scheduleExpiry(getDb(), botId, change.hours);
        await enableTracing(getDb(), store, botId, target);
    }
    if (change && !change.enabled) {
        await disableTracing(getDb(), store, botId, target);
        await clearExpiry(getDb(), botId);
    }
    const status = await tracingStatus(store, target);
    const isTracing = status.working || status.published;
    return { ...status, expiresAt: isTracing ? await expiryOf(getDb(), botId) : null };
}

async function routerTracing(connect: BotConnector, request: Request, routerId: string): Promise<Response> {
    await findBot(getDb(), routerId);
    const subBots = await subBotIds(getDb(), routerId);
    if (request.method === 'GET') return json(await forEachBot(subBots, (botId) => botTracing(connect, botId)));
    const body = await jsonBody(request);
    const change = await tracingChange(body);
    const chosen = Array.isArray(body.bots) ? subBots.filter((botId) => (body.bots as unknown[]).includes(botId)) : [];
    if (!chosen.length || chosen.length !== (body.bots as unknown[]).length) {
        throw new HttpError(400, 'Escolha sub-bots deste roteador');
    }
    return json(await forEachBot(chosen, (botId) => botTracing(connect, botId, change)));
}

export const tracingHandler = (connect: BotConnector) =>
    handler(['GET', 'POST'], async (request) => {
        requireSession(request);
        const routerId = new URL(request.url).searchParams.get('router');
        if (routerId) return routerTracing(connect, request, routerId);
        const botId = botParam(request);
        let change: TracingChange | undefined;
        if (request.method === 'POST') {
            change = await tracingChange(await jsonBody(request));
            if (change.enabled && (await subBotIds(getDb(), botId)).length) {
                throw new HttpError(409, 'Ative os sub-bots; o roteador não gera traces');
            }
        }
        return json({ botId, ...(await botTracing(connect, botId, change)) });
    });

export const tracing = tracingHandler(blipConfig);

export const expireHandler = (connect: BotConnector) =>
    handler(['GET'], async (request) => {
        requireCronSecret(request);
        const disable = async (botId: string) =>
            disableTracing(getDb(), connect(await findBot(getDb(), botId)), botId, traceTarget(botId));
        return json(await expireTracing(getDb(), disable));
    });

export const usage = handler(['GET'], async (request) => {
    requireSession(request);
    await ensureSchema(getDb());
    return json({ usedMb: await usedMb(getDb()), limitMb: STORAGE_LIMIT_MB });
});

export const cleanupHandler = handler(['GET'], async (request) => {
    requireCronSecret(request);
    return json({ dropped: await cleanup(getDb()) });
});
