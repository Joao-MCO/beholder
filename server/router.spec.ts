import { gzipSync } from 'node:zlib';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Json } from '../shared/trace';
import type { Bot, BulkTracingResult, TracePage } from '../shared/types';
import { blipConfig, type BotConnector } from './blip';
import { setDb, type Db } from './db';
import { ingestToken, traceTarget } from './env';
import * as handlers from './handlers';
import { ensureSchema } from './schema';

let db: Db;
let cookie: string;
let configs: Map<string, Json>;
let brokenBots: Set<string>;

const KEY = 'Key c2VncmVkbw==';
const SUB_BOTS = ['sub-a', 'sub-b', 'sub-c'];

const connect: BotConnector = ({ botId }) => ({
    async read(version) {
        if (brokenBots.has(botId)) throw new Error('refused');
        return { ...configs.get(`${botId}:${version}`) };
    },
    async write(version, config) {
        configs.set(`${botId}:${version}`, config);
    },
    async readRunning() {
        return null;
    },
    async writeRunning() {},
    async services() {
        return [{ botId: 'sub-a', name: 'Sub A' }];
    },
});

const bots = handlers.botsHandler(connect);
const tracing = handlers.tracingHandler(connect);

function request(path: string, method = 'GET', body?: unknown) {
    return new Request(`https://exemplo.test/api/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

const register = (botId: string, routerId = '') =>
    bots(request('bots', 'POST', { botId, name: botId, tenant: '', authorizationKey: KEY, routerId }));

const bulk = async (enabled: boolean, chosen: string[]) => {
    const response = await tracing(request('tracing?router=roteador', 'POST', { enabled, bots: chosen }));
    return { status: response.status, results: (await response.json()) as BulkTracingResult[] };
};

const send = (botId: string, body: unknown) => handlers.ingest(request(`ingest/${ingestToken(botId)}`, 'POST', body));

const listTraces = async (query: string) =>
    ((await (await handlers.traces(request(`traces?${query}`))).json()) as TracePage).items;

beforeEach(async () => {
    Object.assign(process.env, {
        APP_PASSWORD: 'senha-de-teste',
        SESSION_SECRET: 'segredo-de-sessao',
        TRACE_INGEST_SECRET: 'segredo-de-ingestao',
        CREDENTIALS_ENCRYPTION_KEY: 'ab'.repeat(32),
        PUBLIC_BASE_URL: 'https://exemplo.test',
    });
    db = new PGlite() as unknown as Db;
    setDb(db);
    await ensureSchema(db);
    configs = new Map();
    brokenBots = new Set();
    cookie = '';
    const login = await handlers.session(request('session', 'POST', { password: 'senha-de-teste' }));
    cookie = login.headers.get('set-cookie')!.split(';')[0];
    await register('roteador');
    for (const botId of SUB_BOTS) await register(botId, 'roteador');
    await register('avulso');
});

afterEach(() => vi.unstubAllGlobals());

describe('router registry', () => {
    it('lists each sub-bot with its router', async () => {
        const listed = (await (await bots(request('bots'))).json()) as Bot[];
        expect(listed.find((bot) => bot.botId === 'sub-a')?.routerId).toBe('roteador');
        expect(listed.find((bot) => bot.botId === 'avulso')?.routerId).toBeNull();
    });

    it('refuses an unknown router, itself and a second level', async () => {
        expect((await register('x', 'nao-existe')).status).toBe(400);
        expect((await register('y', 'sub-a')).status).toBe(400);
        const link = (botId: string, routerId: string) =>
            bots(request(`bots?bot=${botId}`, 'PUT', { name: botId, tenant: '', routerId }));
        expect((await link('avulso', 'avulso')).status).toBe(400);
        expect((await link('roteador', 'avulso')).status).toBe(400);
    });

    it('returns the suggestions found by the router key', async () => {
        const response = await bots(request('bots?suggest=roteador'));
        expect(await response.json()).toEqual([{ botId: 'sub-a', name: 'Sub A' }]);
    });
});

describe('bulk tracing', () => {
    it('writes only the chosen sub-bots and never the router', async () => {
        await register('sub-d', 'roteador');
        const { results } = await bulk(true, SUB_BOTS);
        expect(results.every((result) => result.working && result.published)).toBe(true);
        expect(configs.get('sub-a:published')?.TraceTarget).toBe(traceTarget('sub-a'));
        expect([...configs.keys()].filter((key) => /^(sub-d|roteador|avulso):/.test(key))).toEqual([]);
    });

    it('keeps going when one sub-bot fails and reports it', async () => {
        brokenBots.add('sub-b');
        const { status, results } = await bulk(true, SUB_BOTS);
        expect(status).toBe(200);
        expect(results.map((result) => Boolean(result.error))).toEqual([false, true, false]);
        expect(configs.has('sub-c:working')).toBe(true);
    });

    it('restores the previous destination of each sub-bot', async () => {
        for (const botId of SUB_BOTS) configs.set(`${botId}:working`, { TraceTarget: `https://antes/${botId}` });
        await bulk(true, SUB_BOTS);
        await bulk(false, SUB_BOTS);
        for (const botId of SUB_BOTS) expect(configs.get(`${botId}:working`)?.TraceTarget).toBe(`https://antes/${botId}`);
    });

    it('talks to at most five bots at a time', async () => {
        const many = Array.from({ length: 12 }, (_, index) => `lote-${index}`);
        for (const botId of many) await register(botId, 'roteador');
        const busy = new Set<string>();
        let peak = 0;
        const slow = handlers.tracingHandler((credentials) => {
            const store = connect(credentials);
            return {
                ...store,
                async read(version) {
                    busy.add(credentials.botId);
                    peak = Math.max(peak, busy.size);
                    await new Promise((resolve) => setTimeout(resolve, 5));
                    busy.delete(credentials.botId);
                    return store.read(version);
                },
            };
        });
        await slow(request('tracing?router=roteador', 'POST', { enabled: true, bots: many }));
        expect(peak).toBe(5);
    });

    it('refuses bots outside the router and enabling the router itself', async () => {
        expect((await bulk(true, ['avulso'])).status).toBe(400);
        expect((await bulk(true, [])).status).toBe(400);
        const single = await tracing(request('tracing?bot=roteador', 'POST', { enabled: true }));
        expect(single.status).toBe(409);
        expect(configs.size).toBe(0);
    });

    it('refuses deleting a router with an active sub-bot, then unlinks the rest', async () => {
        const remove = () => bots(request('bots?bot=roteador', 'DELETE'));
        await bulk(true, ['sub-a']);
        expect((await remove()).status).toBe(409);
        await bulk(false, ['sub-a']);
        expect((await remove()).status).toBe(204);
        const listed = (await (await bots(request('bots'))).json()) as Bot[];
        expect(listed.every((bot) => bot.routerId === null)).toBe(true);
    });
});

describe('router view', () => {
    it('gathers the sub-bot traces, names their origin and filters by bot', async () => {
        await send('sub-a', { input: 'um' });
        await send('sub-b', { input: 'dois' });
        await send('avulso', { input: 'fora' });
        const all = await listTraces('router=roteador');
        expect(all.map((trace) => `${trace.botId}:${trace.input}`).sort()).toEqual(['sub-a:um', 'sub-b:dois']);
        expect((await listTraces('router=roteador&bot=sub-a')).map((trace) => trace.input)).toEqual(['um']);
        expect((await handlers.traces(request('traces?router=roteador&bot=avulso'))).status).toBe(400);
    });

    it('flags warnings and counts trace level actions', async () => {
        await send('sub-a', { warning: 'devagar', outputActions: [{ type: 'ProcessHttp', error: 'falhou' }] });
        await send('sub-b', { states: [{ inputActions: [{ warning: 'atenção' }] }] });
        const listed = await listTraces('router=roteador');
        const fromTrace = listed.find((trace) => trace.botId === 'sub-a')!;
        const fromState = listed.find((trace) => trace.botId === 'sub-b')!;
        expect(fromTrace).toMatchObject({ warning: true, actionCount: 1, error: true });
        expect(fromState).toMatchObject({ warning: true, actionCount: 0, error: false });
        expect(fromState.blocks[0].warning).toBe(true);
    });
});

describe('router context bucket', () => {
    const answer = (resource: unknown) =>
        vi.stubGlobal('fetch', async () => Response.json({ status: 'success', resource }));
    const services = () => blipConfig({ botId: 'roteador', tenant: '', authorizationKey: KEY }).services('roteador');

    it('reads identifiers and names from the compressed bucket', async () => {
        const context = { routers: { roteador: { servicos: [{ b: 'sub-a', n: 'Sub A' }, { n: 'sem id' }] } } };
        answer({ gz: gzipSync(JSON.stringify(context)).toString('base64') });
        expect(await services()).toEqual([{ botId: 'sub-a', name: 'Sub A' }]);
    });

    it('returns nothing for an unexpected format', async () => {
        answer({ gz: 'não é gzip' });
        expect(await services()).toEqual([]);
    });
});
