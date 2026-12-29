import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Json } from '../shared/trace';
import type { ContactView } from '../shared/types';
import { blipContact, type BotConnector, type ContactConnector } from './blip';
import { setDb, type Db } from './db';
import * as handlers from './handlers';
import { ensureSchema } from './schema';
import { saveTrace } from './traces';

const ROUTER_KEY = 'Key cm90ZWFkb3I=';
const SUB_KEY = 'Key c3ViLWJvdA==';
const identity = 'pessoa@0mn.io';

let db: Db;
let cookie: string;
let variables: Map<string, string>;
let usedKeys: string[];
let stubbornVariables: string[];
let ignoredVariables: string[];
let savedExtras: Record<string, string> | undefined;
let savedContacts: unknown[];

const connectBot: BotConnector = () => ({
    read: async () => ({}),
    write: async () => {},
    readRunning: async () => null,
    writeRunning: async () => {},
    services: async () => [],
});

const connectContact: ContactConnector = ({ authorizationKey }) => {
    usedKeys.push(authorizationKey);
    return {
        variables: async () => [...variables].map(([name, value]) => ({ name, value, type: 'text/plain' })),
        setVariable: async (_identity, { name, value }) => {
            variables.set(name, value);
        },
        deleteVariable: async (_identity, name) => {
            if (stubbornVariables.includes(name)) throw new Error('refused');
            if (ignoredVariables.includes(name)) return;
            variables.delete(name);
        },
        contact: async () => (savedExtras ? { identity, extras: savedExtras } : null),
        saveContact: async (next) => {
            savedContacts.push(next);
        },
    };
};

const contact = handlers.contactHandler(connectContact);

function request(path: string, body: unknown) {
    return new Request(`https://exemplo.test/api/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
    });
}

async function traceFrom(owner: unknown) {
    const body = { owner, user: `${identity}/instancia`, states: [] };
    const id = await saveTrace(db, 'sub', JSON.stringify(body), body);
    const { rows } = await db.query<{ received_at: Date }>('SELECT received_at FROM traces WHERE id = $1', [id]);
    return { bot: 'sub', id, at: new Date(rows[0].received_at).toISOString() };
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
    cookie = '';
    const login = await handlers.session(request('session', { password: 'senha-de-teste' }));
    cookie = login.headers.get('set-cookie')!.split(';')[0];
    const bots = handlers.botsHandler(connectBot);
    await bots(request('bots', { botId: 'router', name: 'R', authorizationKey: ROUTER_KEY }));
    await bots(request('bots', { botId: 'sub', name: 'S', authorizationKey: SUB_KEY, routerId: 'router' }));
    variables = new Map([
        ['nome', 'Ana'],
        ['stateid@fluxo', 'menu'],
    ]);
    usedKeys = [];
    stubbornVariables = [];
    ignoredVariables = [];
    savedExtras = undefined;
    savedContacts = [];
});

describe('user data of a trace', () => {
    it.each([
        ['the router', { name: 'router', domain: 'msging.net' }, ROUTER_KEY, 'router'],
        ['the bot itself', 'sub@msging.net', SUB_KEY, 'sub'],
        ['nobody', undefined, SUB_KEY, 'sub'],
    ])('uses the key of %s when it owns the data', async (_case, owner, key, ownerBotId) => {
        const trace = await traceFrom(owner);
        const response = await contact(request('contact', { ...trace, operation: 'read' }));
        expect((await response.json()) as ContactView).toMatchObject({ identity, owner: ownerBotId });
        expect(usedKeys).toEqual([key]);
    });

    it('refuses data owned by a bot that is not registered', async () => {
        const trace = await traceFrom({ name: 'outro', domain: 'msging.net' });
        expect((await contact(request('contact', { ...trace, operation: 'resetContext' }))).status).toBe(409);
        expect(usedKeys).toEqual([]);
        expect(variables.size).toBe(2);
    });

    it('uses any registered owner, even outside this router', async () => {
        const bots = handlers.botsHandler(connectBot);
        await bots(request('bots', { botId: 'outro', name: 'O', authorizationKey: 'Key b3V0cm8=' }));
        const trace = await traceFrom({ name: 'outro', domain: 'msging.net' });
        const response = await contact(request('contact', { ...trace, operation: 'read' }));
        expect(response.status).toBe(200);
        expect(usedKeys).toEqual(['Key b3V0cm8=']);
    });

    it('does not report success while variables are still listed', async () => {
        const trace = await traceFrom(undefined);
        ignoredVariables = ['nome'];
        const response = await contact(request('contact', { ...trace, operation: 'resetContext' }));
        expect(response.status).toBe(502);
    });

    it('keeps the extras that were not edited', async () => {
        const trace = await traceFrom(undefined);
        savedExtras = { plano: 'ouro', origem: 'site' };
        const edited = { name: 'Bia', email: '', phoneNumber: '', extras: { plano: 'prata' } };
        await contact(request('contact', { ...trace, operation: 'saveContact', ...edited }));
        expect(savedContacts).toEqual([{ identity, ...edited, extras: { plano: 'prata', origem: 'site' } }]);
    });

    it('requires a session', async () => {
        const trace = await traceFrom(undefined);
        cookie = '';
        expect((await contact(request('contact', { ...trace, operation: 'read' }))).status).toBe(401);
    });

    it('resets the whole context and reports what could not be deleted', async () => {
        const trace = await traceFrom(undefined);
        const reset = () => contact(request('contact', { ...trace, operation: 'resetContext' }));
        stubbornVariables = ['nome'];
        const partial = await reset();
        expect(partial.status).toBe(502);
        expect(await partial.json()).toEqual({ error: '1 variável(is) não foram apagadas' });
        expect([...variables.keys()]).toEqual(['nome']);
        stubbornVariables = [];
        expect((await reset()).status).toBe(200);
        expect(variables.size).toBe(0);
    });

    it('sets a variable and refuses an empty name', async () => {
        const trace = await traceFrom(undefined);
        const set = (name: string) =>
            contact(request('contact', { ...trace, operation: 'setVariable', name, value: 'Bia', type: 'text/plain' }));
        expect((await set('nome')).status).toBe(200);
        expect(variables.get('nome')).toBe('Bia');
        expect((await set('')).status).toBe(400);
    });
});

describe('user data commands', () => {
    afterEach(() => vi.unstubAllGlobals());

    function stubBlip(answer: (command: Json) => Json) {
        const sent: Json[] = [];
        vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
            const command = JSON.parse(String(init.body)) as Json;
            sent.push(command);
            return Response.json({ status: 'success', ...answer(command) });
        });
        return { sent, client: blipContact({ botId: 'bot', tenant: '', authorizationKey: 'Key abc' }) };
    }

    it('talks to the builder and the CRM, keeping the variable type', async () => {
        const { sent, client } = stubBlip(() => ({
            resource: { items: [{ name: 'dados', type: 'application/json', value: { a: 1 } }] },
        }));
        const [variable] = await client.variables(identity);
        await client.setVariable(identity, { ...variable, name: 'stateid@f x' });
        await client.deleteVariable(identity, 'dados');
        await client.saveContact({ identity, name: 'Ana', email: '', extras: {} });
        expect(variable).toEqual({ name: 'dados', type: 'application/json', value: '{"a":1}' });
        expect(sent.map(({ method, to, uri }) => [method, to, uri])).toEqual([
            ['get', 'postmaster@builder.msging.net', `/contexts/${identity}?withContextValues=true`],
            ['set', 'postmaster@builder.msging.net', `/contexts/${identity}/stateid@f%20x`],
            ['delete', 'postmaster@builder.msging.net', `/contexts/${identity}/dados`],
            ['merge', 'postmaster@crm.msging.net', '/contacts'],
        ]);
        expect(sent[1]).toMatchObject({ type: 'application/json', resource: { a: 1 } });
        expect(sent[3]).toMatchObject({ type: 'application/vnd.lime.contact+json' });
        expect(sent[3].resource).not.toHaveProperty('email');
    });

    it('treats what was never saved as empty', async () => {
        const { client } = stubBlip(() => ({ status: 'failure', reason: { code: 67 } }));
        expect(await client.variables(identity)).toEqual([]);
        expect(await client.contact(identity)).toBeNull();
    });
});
