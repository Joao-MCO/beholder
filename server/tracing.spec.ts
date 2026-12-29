import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Json } from '../shared/trace';
import { blipConfig, type ConfigStore, type RunningConfiguration, type Version } from './blip';
import type { Db } from './db';
import { ensureSchema } from './schema';
import { disableTracing, enableTracing, tracingStatus } from './tracing';

const TARGET = 'https://exemplo.test/api/ingest/bot.hmac';
const OFFICIAL = 'https://oficial.test/trace';

let db: Db;
let buckets: Record<Version, Json>;
let running: RunningConfiguration;
let writes: RunningConfiguration[];
let corruptNextWrite: boolean;

const applicationWith = (configuration: Json) =>
    JSON.stringify({ identifier: 'bot', settings: { flow: { states: [1], configuration } } });
const configurationOf = (application: string) => JSON.parse(application).settings.flow.configuration as Json;

const store: ConfigStore = {
    read: async (version) => ({ ...buckets[version] }),
    write: async (version, config) => {
        buckets[version] = config;
    },
    readRunning: async () => ({ ...running }),
    writeRunning: async (next) => {
        writes.push(next);
        running = corruptNextWrite ? { ...next, application: '{"identifier":"outro"}' } : { ...next };
        corruptNextWrite = false;
    },
};

beforeEach(async () => {
    process.env.CREDENTIALS_ENCRYPTION_KEY = 'ab'.repeat(32);
    db = new PGlite() as unknown as Db;
    await ensureSchema(db);
    buckets = { working: {}, published: {} };
    running = {
        owner: 'builder@msging.net',
        caller: 'bot@msging.net',
        template: 'master',
        application: applicationWith({ clientName: 'x', TraceTargetType: 'Http', TraceTarget: OFFICIAL }),
    };
    writes = [];
    corruptNextWrite = false;
});

describe('running configuration', () => {
    it('changes only the trace variables when enabling', async () => {
        const before = JSON.parse(running.application);
        await enableTracing(db, store, 'bot', TARGET);
        before.settings.flow.configuration = {
            clientName: 'x',
            TraceTargetType: 'Http',
            TraceMode: 'All',
            TraceTarget: TARGET,
            TraceCacheMode: '0',
        };
        expect(JSON.parse(running.application)).toEqual(before);
        expect(running.template).toBe('master');
    });

    it('gives the previous destination back when disabling', async () => {
        await enableTracing(db, store, 'bot', TARGET);
        await enableTracing(db, store, 'bot', TARGET);
        await disableTracing(db, store, 'bot', TARGET);
        expect(configurationOf(running.application)).toEqual({ clientName: 'x', TraceTargetType: 'Http', TraceTarget: OFFICIAL });
    });

    it('uses the published destination when the running one already pointed here', async () => {
        buckets.published = { TraceTarget: OFFICIAL };
        running.application = applicationWith({ TraceTarget: TARGET });
        await db.query(`INSERT INTO tracing_backup (bot_id, version, original) VALUES ('bot', 'published', $1)`, [
            JSON.stringify({ TraceTarget: OFFICIAL }),
        ]);
        buckets.published = { TraceTarget: TARGET };
        await disableTracing(db, store, 'bot', TARGET);
        expect(configurationOf(running.application)).toEqual({ TraceTarget: OFFICIAL });
    });

    it('restores the original document when the result is not the intended one', async () => {
        const original = running.application;
        corruptNextWrite = true;
        await expect(enableTracing(db, store, 'bot', TARGET)).rejects.toThrow('restaurada');
        expect(running.application).toBe(original);
    });

    it('keeps the original document encrypted before writing', async () => {
        await enableTracing(db, store, 'bot', TARGET);
        const { rows } = await db.query<{ original: string }>(
            `SELECT original FROM tracing_backup WHERE bot_id = 'bot' AND version = 'application-document'`,
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].original).not.toContain('identifier');
    });

    it('reports the state of the running bot', async () => {
        buckets = { working: { TraceTarget: TARGET }, published: { TraceTarget: TARGET } };
        expect(await tracingStatus(store, TARGET)).toEqual({ working: true, published: false });
        await enableTracing(db, store, 'bot', TARGET);
        expect(await tracingStatus(store, TARGET)).toEqual({ working: true, published: true });
    });
});

describe('running configuration commands', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('reads and writes the application document with the bot key', async () => {
        const sent: Json[] = [];
        const items = [
            { owner: 'builder@msging.net', caller: 'bot@msging.net', name: 'Application', value: '{}' },
            { owner: 'builder@msging.net', caller: 'bot@msging.net', name: 'Template', value: 'master' },
        ];
        vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
            sent.push(JSON.parse(String(init.body)) as Json);
            return Response.json({ status: 'success', resource: { items } });
        });
        const client = blipConfig({ botId: 'bot', tenant: '', authorizationKey: 'Key abc' });
        const current = await client.readRunning();
        await client.writeRunning(current as RunningConfiguration);
        expect(sent[0]).toMatchObject({
            method: 'get',
            to: 'postmaster@msging.net',
            uri: 'lime://bot@msging.net/configuration/caller',
        });
        expect(sent[1]).toMatchObject({
            method: 'set',
            to: 'postmaster@msging.net',
            uri: 'lime://builder@msging.net/configuration?caller=bot%40msging.net',
            type: 'application/json',
            resource: { Template: 'master', Application: '{}' },
        });
    });
});

describe('partial failure', () => {
    it('leaves the running bot untouched when the builder refuses the write', async () => {
        const original = running.application;
        const failing: ConfigStore = {
            ...store,
            write: async () => {
                throw new Error('refused');
            },
        };
        await expect(enableTracing(db, failing, 'bot', TARGET)).rejects.toThrow('refused');
        expect(running.application).toBe(original);
        expect(writes).toEqual([]);
    });

    it('lets the builder be restored when the running bot refuses the write', async () => {
        const original = running.application;
        buckets = { working: { TraceTarget: OFFICIAL }, published: {} };
        const failing: ConfigStore = {
            ...store,
            writeRunning: async () => {
                throw new Error('refused');
            },
        };
        await expect(enableTracing(db, failing, 'bot', TARGET)).rejects.toThrow('refused');
        await disableTracing(db, store, 'bot', TARGET);
        expect(buckets).toEqual({ working: { TraceTarget: OFFICIAL }, published: {} });
        expect(running.application).toBe(original);
    });
});
