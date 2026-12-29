import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Json } from '../shared/trace';
import type { Bot, TracePage } from '../shared/types';
import type { BotConnector } from './blip';
import { setDb, type Db } from './db';
import { ingestToken } from './env';
import * as handlers from './handlers';
import { ensureSchema } from './schema';

let db: Db;
let cookie: string;
let configs: Map<string, Json>;
let isBlipDown: boolean;
let receivedKeys: string[];

const REJECTED_KEY = 'Key cmVqZWl0YWRh';
const SECRET_KEY = 'Key c2VncmVkby1kby1ib3Q=';

const connect: BotConnector = ({ authorizationKey }) => ({
    async read(version) {
        receivedKeys.push(authorizationKey);
        if (isBlipDown || authorizationKey === REJECTED_KEY) throw new Error('refused');
        return { ...configs.get(`${authorizationKey}:${version}`) };
    },
    async write(version, config) {
        configs.set(`${authorizationKey}:${version}`, config);
    },
    async readRunning() {
        return null;
    },
    async writeRunning() {},
    async services() {
        return [];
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

function register(botId: string, overrides: Record<string, string> = {}) {
    const body = { botId, name: botId, tenant: 'contrato', authorizationKey: SECRET_KEY, ...overrides };
    return bots(request('bots', 'POST', body));
}

function sendTrace(token: string, input: string) {
    return handlers.ingest(request(`ingest/${token}`, 'POST', { input }));
}

async function listInputs(botId: string) {
    const response = await handlers.traces(request(`traces?bot=${botId}`));
    return ((await response.json()) as TracePage).items;
}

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
    isBlipDown = false;
    receivedKeys = [];
    cookie = '';
    const login = await handlers.session(request('session', 'POST', { password: 'senha-de-teste' }));
    cookie = login.headers.get('set-cookie')!.split(';')[0];
});

describe('bot registry', () => {
    it('não devolve a chave nem a guarda em texto puro', async () => {
        expect((await register('bot-a')).status).toBe(201);
        const listed = await (await bots(request('bots'))).text();
        const stored = JSON.stringify((await db.query('SELECT * FROM bots')).rows);
        expect(listed).toContain('bot-a');
        expect(listed).not.toContain('c2VncmVkby');
        expect(stored).not.toContain('c2VncmVkby');
        expect(receivedKeys).toEqual([SECRET_KEY]);
    });

    it.each(['evil.com/x', 'a.b', 'Maiusculo', 'a#b', 'a@b', 'a:80'])('recusa o tenant %s', async (tenant) => {
        expect((await register('bot-a', { tenant })).status).toBe(400);
        expect(receivedKeys).toEqual([]);
    });

    it('exige a chave para trocar o tenant e mantém a atual quando em branco', async () => {
        await register('bot-a');
        const update = (body: unknown) => bots(request('bots?bot=bot-a', 'PUT', body));
        expect((await update({ name: 'Novo', tenant: 'outro' })).status).toBe(400);
        expect((await update({ name: 'Novo', tenant: 'contrato', authorizationKey: '' })).status).toBe(200);
        expect(receivedKeys.at(-1)).toBe(SECRET_KEY);
        expect((await update({ name: 'Novo', tenant: 'outro', authorizationKey: SECRET_KEY })).status).toBe(200);
    });

    it('não salva uma chave recusada pelo Blip', async () => {
        expect((await register('bot-a', { authorizationKey: REJECTED_KEY })).status).toBeGreaterThanOrEqual(500);
        expect(await (await bots(request('bots'))).json()).toEqual([]);
    });

    it('recusa identificador repetido', async () => {
        await register('bot-a');
        expect((await register('bot-a')).status).toBe(409);
    });

    it('recusa excluir com tracing ativo ou com o Blip fora do ar', async () => {
        await register('bot-a');
        await sendTrace(ingestToken('bot-a'), 'oi');
        const remove = () => bots(request('bots?bot=bot-a', 'DELETE'));
        const toggle = (enabled: boolean) => tracing(request('tracing?bot=bot-a', 'POST', { enabled }));

        await toggle(true);
        expect((await remove()).status).toBe(409);
        process.env.PUBLIC_BASE_URL = 'https://novo-dominio.test';
        expect((await remove()).status).toBe(409);
        process.env.PUBLIC_BASE_URL = 'https://exemplo.test';
        await toggle(false);

        isBlipDown = true;
        expect((await remove()).status).toBe(502);
        isBlipDown = false;
        expect((await remove()).status).toBe(204);
        expect((await db.query('SELECT * FROM traces')).rows).toEqual([]);
    });

    it('recusa excluir e mantém o backup quando a URL de ingestão é de um formato anterior', async () => {
        await register('bot-a');
        await tracing(request('tracing?bot=bot-a', 'POST', { enabled: true }));
        configs.set(`${SECRET_KEY}:working`, { TraceTarget: 'https://exemplo.test/api/ingest/segredo-antigo' });
        configs.set(`${SECRET_KEY}:published`, { TraceTarget: 'https://exemplo.test/api/ingest/segredo-antigo' });
        expect((await bots(request('bots?bot=bot-a', 'DELETE'))).status).toBe(409);
        expect((await db.query('SELECT * FROM tracing_backup')).rows).toHaveLength(2);
    });

    it('força a exclusão só quando não dá para confirmar no Blip', async () => {
        await register('bot-a');
        const remove = () => bots(request('bots?bot=bot-a&force=1', 'DELETE'));
        await tracing(request('tracing?bot=bot-a', 'POST', { enabled: true }));
        expect((await remove()).status).toBe(409);
        isBlipDown = true;
        expect((await remove()).status).toBe(204);
        expect((await db.query('SELECT * FROM bots')).rows).toEqual([]);
    });

    it('não estende a exclusão forçada aos sub-bots do roteador', async () => {
        await register('router');
        await register('sub', { routerId: 'router' });
        isBlipDown = true;
        expect((await bots(request('bots?bot=router&force=1', 'DELETE'))).status).toBe(409);
    });

    it('não apaga nada quando a exclusão falha no meio', async () => {
        await register('bot-a');
        await register('sub', { routerId: 'bot-a' });
        await sendTrace(ingestToken('bot-a'), 'oi');
        await db.query(`CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql
            AS $$ BEGIN RAISE EXCEPTION 'recusado'; END $$`);
        await db.query('CREATE TRIGGER refuse_delete BEFORE DELETE ON bots FOR EACH ROW EXECUTE FUNCTION refuse()');

        expect((await bots(request('bots?bot=bot-a', 'DELETE'))).status).toBe(500);
        expect((await db.query('SELECT * FROM traces')).rows).toHaveLength(1);
        expect((await db.query('SELECT * FROM bots WHERE router_id = $1', ['bot-a'])).rows).toHaveLength(1);
    });

    it('guarda o ambiente, mantém quando ausente e recusa valor inválido', async () => {
        const environmentOf = async () => ((await (await bots(request('bots'))).json()) as Bot[])[0].environment;
        const update = (body: Record<string, unknown>) =>
            bots(request('bots?bot=bot-a', 'PUT', { name: 'bot-a', tenant: 'contrato', ...body }));

        await register('bot-a');
        expect(await environmentOf()).toBeNull();
        expect((await update({ environment: 'production' })).status).toBe(200);
        expect((await update({})).status).toBe(200);
        expect(await environmentOf()).toBe('production');
        expect((await update({ environment: 'outro' })).status).toBe(400);
        expect((await update({ environment: null })).status).toBe(200);
        expect(await environmentOf()).toBeNull();
    });

    it('exige sessão nas rotas', async () => {
        cookie = '';
        for (const route of [bots, tracing, handlers.traces, handlers.trace, handlers.usage]) {
            expect((await route(request('x?bot=bot-a'))).status).toBe(401);
        }
    });
});

describe('separação entre bots', () => {
    beforeEach(async () => {
        await register('bot-a');
        await register('bot-b');
    });

    it('não mistura traces na lista nem no detalhe', async () => {
        expect((await sendTrace(ingestToken('bot-a'), 'mensagem de a')).status).toBe(204);
        const [trace] = await listInputs('bot-a');
        expect(trace.input).toBe('mensagem de a');
        expect(await listInputs('bot-b')).toEqual([]);
        const detail = `trace?id=${trace.id}&at=${trace.receivedAt}`;
        expect((await handlers.trace(request(`${detail}&bot=bot-a`))).status).toBe(200);
        expect((await handlers.trace(request(`${detail}&bot=bot-b`))).status).toBe(404);
    });

    it('não aceita a assinatura de um bot para gravar no outro', async () => {
        const signatureOfA = ingestToken('bot-a').split('.').at(-1);
        expect((await sendTrace(`bot-b.${signatureOfA}`, 'x')).status).toBe(404);
        expect((await sendTrace(ingestToken('nao-cadastrado'), 'x')).status).toBe(404);
        expect(await listInputs('bot-b')).toEqual([]);
    });
});
