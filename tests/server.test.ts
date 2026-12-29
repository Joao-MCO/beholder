import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ConfigStore } from '../server/blip';
import { setDb, type Db } from '../server/db';
import { encryptSecret } from '../server/crypto';
import { ingestToken, traceTarget } from '../server/env';
import { expiryOf, scheduleExpiry } from '../server/expiry';
import * as h from '../server/handlers';
import { cleanup, ensureSchema } from '../server/schema';
import { blockErrors, listTraces, saveTrace, summarize } from '../server/traces';
import { disableTracing, enableTracing } from '../server/tracing';
import type { Json } from '../shared/trace';
import type { TracePage, TraceSummary } from '../shared/types';
import { fetchSince, mergeTraces } from '../src/live';

let db: Db;
const BOT = 'bot-teste';

beforeEach(async () => {
  Object.assign(process.env, {
    CREDENTIALS_ENCRYPTION_KEY: 'ab'.repeat(32),
    TRACE_INGEST_SECRET: 'segredo-ingestao',
    CRON_SECRET: 'segredo-cron',
    PUBLIC_BASE_URL: 'https://exemplo.test',
  });
  db = new PGlite() as unknown as Db;
  setDb(db);
  await ensureSchema(db);
  await db.query(`INSERT INTO bots VALUES ($1, 'Teste', '', 'x')`, [BOT]);
});

const req = (path: string, init?: RequestInit) => new Request(`https://exemplo.test/api/${path}`, init);
const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  req(path, { method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers } });
const count = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM traces')).rows[0].n);

describe('ingestão', () => {
  const send = (body: string, token = ingestToken(BOT)) => h.ingest(post(`ingest/${token}`, body));

  it('guarda o JSON bruto mesmo em formato inesperado', async () => {
    for (const body of ['{"qualquer":{"coisa":1}}', '[1,2]', '{"States":"não é lista","User":5}', '{"input":"a\\u0000b"}']) {
      expect((await send(body)).status).toBe(204);
    }
    expect(await count()).toBe(4);
  });

  it('lê chaves em PascalCase e marca erro de ação', () => {
    const s = summarize({ User: 'a@wa.gw.msging.net', States: [{ OutputActions: [{ Error: 'x' }] }] });
    expect(s).toMatchObject({ channel: 'wa.gw.msging.net', error: true });
  });

  it('recusa token errado, JSON inválido e corpo grande', async () => {
    expect((await send('{}', 'errado')).status).toBe(404);
    expect((await send('não é json')).status).toBe(400);
    expect((await send(JSON.stringify({ a: 'x'.repeat(h.MAX_BODY_BYTES) }))).status).toBe(413);
    expect(await count()).toBe(0);
  });
});

describe('desligamento automático', () => {
  it('recusa chamada sem o segredo do cron', async () => {
    const expire = h.expireHandler(() => {
      throw new Error('não deveria chamar o Blip');
    });
    expect((await expire(req('expire'))).status).toBe(401);
    expect((await expire(req('expire', { headers: { authorization: 'Bearer segredo-cron' } }))).status).toBe(200);
  });
});

describe('reativação durante o desligamento', () => {
  it('mantém o prazo novo', async () => {
    process.env.CRON_SECRET = 'segredo-cron';
    await db.query('UPDATE bots SET authorization_key = $2 WHERE bot_id = $1', [BOT, encryptSecret('Key abc', BOT)]);
    await scheduleExpiry(db, BOT, 1);
    await db.query(`UPDATE tracing_expiry SET expires_at = now() - interval '1 minute'`);
    const target = traceTarget(BOT);
    const expire = h.expireHandler(() => ({
      read: async () => ({ TraceTarget: target }),
      write: async () => scheduleExpiry(db, BOT, 4),
      readRunning: async () => null,
      writeRunning: async () => {},
      services: async () => [],
    }));

    await expire(req('expire', { headers: { authorization: 'Bearer segredo-cron' } }));

    expect(await expiryOf(db, BOT)).not.toBeNull();
  });
});

describe('análise dos traces', () => {
  const state = (name: string, error?: string) => ({ extensionData: { name }, outputActions: error ? [{ error }] : [] });
  const save = (botId: string, body: Json) => saveTrace(db, botId, JSON.stringify(body), body);
  const inputs = async (filter: Parameters<typeof listTraces>[2]) =>
    (await listTraces(db, [BOT, 'sub'], filter)).items.map((item) => item.input).sort();

  beforeEach(async () => {
    await save(BOT, { input: 'um', states: [state('Menu 100%'), state('Consulta_API', 'x')] });
    await save(BOT, { input: 'dois', states: [state('Menu 100 reais'), state('ConsultaXAPI')] });
    await save('sub', { input: 'tres \u0000 \ud800', states: [state('Consulta_API\u0000 \ud800', 'x')] });
  });

  it('filtra por bloco sem diferenciar maiúsculas e trata % e _ como texto', async () => {
    expect(await inputs({ block: 'menu 100%' })).toEqual(['um']);
    expect(await inputs({ block: 'consulta_' })).toHaveLength(2);
  });

  it('busca texto no payload e trata % e _ como texto', async () => {
    expect(await inputs({ text: 'Consulta_API"' })).toEqual(['um']);
    expect(await inputs({ text: '100%' })).toEqual(['um']);
  });

  it('conta os erros por bloco, por bot e período', async () => {
    const found = await blockErrors(db, [BOT], {});
    expect(found[0]).toEqual({ botId: BOT, block: 'Consulta_API', errors: 1, total: 1 });
    expect(found.every((item) => item.botId === BOT)).toBe(true);
    expect(await blockErrors(db, [BOT, 'sub'], {})).toHaveLength(5);
    expect(await blockErrors(db, [BOT], { from: new Date(Date.now() + 60_000) })).toEqual([]);
  });
});

describe('limpeza', () => {
  it('exige o segredo do cron e falha fechado sem variável', async () => {
    expect((await h.cleanupHandler(req('cleanup'))).status).toBe(401);
    const ok = await h.cleanupHandler(req('cleanup', { headers: { authorization: 'Bearer segredo-cron' } }));
    expect(ok.status).toBe(200);
    delete process.env.CRON_SECRET;
    const closed = await h.cleanupHandler(req('cleanup', { headers: { authorization: 'Bearer ' } }));
    expect(closed.status).toBe(500);
  });
});

describe('retenção e paginação', () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

  it('esconde e apaga o que passou de 7 dias', async () => {
    const old = daysAgo(10);
    await ensureSchema(db, old);
    await db.query(
      `INSERT INTO traces VALUES (gen_random_uuid(), $1, $2, 'u', '', false, '{"blocks":[]}', '{}')`,
      [old.toISOString(), BOT],
    );
    await saveTrace(db, BOT, '{}', {});
    expect((await listTraces(db, BOT, {})).items).toHaveLength(1);
    expect((await cleanup(db)).length).toBeGreaterThan(0);
    expect(await count()).toBe(1);
  });

  it('perto do limite apaga dias antigos, nunca o de hoje', async () => {
    await saveTrace(db, BOT, '{}', {});
    await cleanup(db, new Date(), 0);
    expect(await count()).toBe(1);
  });

  it('rajada concorrente chega sem perda nem duplicata, inclusive paginando', async () => {
    const fetchPage = async (cursor: Record<string, string>): Promise<TracePage> =>
      listTraces(db, BOT, { after: { at: new Date(cursor.afterAt), id: cursor.afterId } });
    let seen: TraceSummary[] = [];
    await Promise.all(Array.from({ length: 70 }, () => saveTrace(db, BOT, '{}', {})));
    seen = mergeTraces(seen, await fetchSince(seen, fetchPage));
    await Promise.all(Array.from({ length: 70 }, () => saveTrace(db, BOT, '{}', {})));
    seen = mergeTraces(seen, await fetchSince(seen, fetchPage));
    expect(new Set(seen.map((t) => t.id)).size).toBe(140);
    expect(seen).toHaveLength(140);

    const late = new Date(Date.parse(seen[0].receivedAt) - 3_000).toISOString();
    await db.query(`INSERT INTO traces VALUES (gen_random_uuid(), $1, $2, 'u', '', false, '{"blocks":[]}', '{}')`, [late, BOT]);
    expect(mergeTraces(seen, await fetchSince(seen, fetchPage))).toHaveLength(141);
  });

  it('pagina o histórico e trata curingas do filtro como texto', async () => {
    for (let i = 0; i < 3; i++) await saveTrace(db, BOT, '{}', { user: `u${i}` });
    const first = await listTraces(db, BOT, {}, 2);
    const last = first.items[1];
    const rest = await listTraces(db, BOT, { before: { at: new Date(last.receivedAt), id: last.id } }, 2);
    expect([first.hasMore, rest.items.length, rest.hasMore]).toEqual([true, 1, false]);
    expect((await listTraces(db, BOT, { user: '%' })).items).toHaveLength(0);
  });
});

describe('ativação', () => {
  const TARGET = 'https://exemplo.test/api/ingest/segredo';
  let configs: Record<string, Json>;
  let writes: number;
  let failRead: string;
  const store: ConfigStore = {
    readRunning: async () => null,
    writeRunning: async () => {},
    read: async (v) => {
      if (v === failRead) throw new Error('falha');
      return structuredClone(configs[v]);
    },
    write: async (v, c) => {
      writes++;
      configs[v] = c;
    },
  };

  beforeEach(() => {
    configs = { working: { outra: 1 }, published: { outra: 2, TraceMode: 'Disabled', TraceTarget: 'https://antigo', TraceCacheMode: '5' } };
    writes = 0;
    failRead = '';
  });

  it('mescla só as quatro chaves e restaura o original, mesmo reativando', async () => {
    const original = structuredClone(configs);
    await enableTracing(db, store, BOT, TARGET);
    await enableTracing(db, store, BOT, TARGET);
    expect(configs.working).toEqual({
      outra: 1,
      TraceTargetType: 'Http',
      TraceMode: 'All',
      TraceTarget: TARGET,
      TraceCacheMode: '0',
    });
    await disableTracing(db, store, BOT, TARGET);
    expect(configs).toEqual(original);
  });

  it('mantém o backup original quando a URL de ingestão muda', async () => {
    const original = structuredClone(configs);
    const NEW_TARGET = 'https://novo.test/api/ingest/outro';
    await enableTracing(db, store, BOT, TARGET);
    await enableTracing(db, store, BOT, NEW_TARGET);
    await disableTracing(db, store, BOT, NEW_TARGET);
    expect(configs).toEqual(original);
  });

  it('não grava nada se uma leitura falhar', async () => {
    failRead = 'published';
    await expect(enableTracing(db, store, BOT, TARGET)).rejects.toThrow();
    await expect(disableTracing(db, store, BOT, TARGET)).rejects.toThrow();
    expect(writes).toBe(0);
  });

  it('não sobrescreve um destino trocado por outra pessoa', async () => {
    await enableTracing(db, store, BOT, TARGET);
    configs.working.TraceTarget = 'https://de-outra-pessoa';
    await disableTracing(db, store, BOT, TARGET);
    expect(configs.working.TraceTarget).toBe('https://de-outra-pessoa');
  });
});
