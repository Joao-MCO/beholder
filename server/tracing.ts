import { isDeepStrictEqual } from 'node:util';
import { isObject, type Json } from '../shared/trace.js';
import type { BulkTracingResult } from '../shared/types.js';
import type { ConfigStore, RunningConfiguration, Version } from './blip.js';
import { encryptSecret } from './crypto.js';
import type { Db } from './db.js';
import { HttpError, INGEST_PATH } from './env.js';
import { ensureSchema } from './schema.js';

const KEYS = ['TraceTargetType', 'TraceMode', 'TraceTarget', 'TraceCacheMode'] as const;
const VERSIONS: Version[] = ['working', 'published'];

const pick = (config: Json): Json => Object.fromEntries(KEYS.filter((k) => k in config).map((k) => [k, config[k]]));

const without = (config: Json): Json =>
  Object.fromEntries(Object.entries(config).filter(([k]) => !(KEYS as readonly string[]).includes(k)));

// Lê as duas versões antes de qualquer gravação: se uma falhar, nada muda.
async function readBoth(store: ConfigStore) {
  return Promise.all(VERSIONS.map(async (version) => ({ version, config: await store.read(version) })));
}

function traceSettings(application: string): Json {
  const document: unknown = JSON.parse(application);
  const settings = isObject(document) ? document.settings : undefined;
  const flow = isObject(settings) ? settings.flow : undefined;
  const configuration = isObject(flow) ? flow.configuration : undefined;
  return isObject(configuration) ? configuration : {};
}

function withTraceSettings(application: string, configuration: Json): string {
  const document = JSON.parse(application) as { settings?: { flow?: Json } };
  if (!document.settings?.flow) return application;
  document.settings.flow.configuration = configuration;
  return JSON.stringify(document);
}

const isOurs = (configuration: Json) => String(configuration.TraceTarget ?? '').includes(INGEST_PATH);

export async function readRunningSettings(store: ConfigStore): Promise<Json> {
  const running = await store.readRunning();
  return running ? traceSettings(running.application) : {};
}

export async function tracingStatus(store: ConfigStore, target: string) {
  const [[working, published], running] = await Promise.all([readBoth(store), store.readRunning()]);
  const inUse = running ? traceSettings(running.application) : published.config;
  return { working: working.config.TraceTarget === target, published: inUse.TraceTarget === target };
}

async function replaceRunning(store: ConfigStore, original: RunningConfiguration, application: string) {
  if (application === original.application) return;
  await store.writeRunning({ ...original, application });
  const stored = await store.readRunning();
  const isIntended =
    stored?.template === original.template &&
    stored !== null &&
    isDeepStrictEqual(JSON.parse(stored.application), JSON.parse(application));
  if (isIntended) return;
  await store.writeRunning(original);
  throw new HttpError(502, 'A configuração em execução mudou de forma inesperada e foi restaurada');
}

async function saveBackup(db: Db, botId: string, version: string, original: string) {
  await db.query(
    `INSERT INTO tracing_backup (bot_id, version, original) VALUES ($1, $2, $3)
     ON CONFLICT (bot_id, version) DO UPDATE SET original = EXCLUDED.original`,
    [botId, version, original],
  );
}

async function findBackup(db: Db, botId: string, version: string): Promise<Json | undefined> {
  const { rows } = await db.query<{ original: string }>(
    'SELECT original FROM tracing_backup WHERE bot_id = $1 AND version = $2',
    [botId, version],
  );
  return rows[0] ? (JSON.parse(rows[0].original) as Json) : undefined;
}

const dropBackup = (db: Db, botId: string, version: string) =>
  db.query('DELETE FROM tracing_backup WHERE bot_id = $1 AND version = $2', [botId, version]);

export async function enableTracing(db: Db, store: ConfigStore, botId: string, target: string) {
  await ensureSchema(db);
  const configs = await readBoth(store);
  const running = await store.readRunning();
  const ours = { TraceTargetType: 'Http', TraceMode: 'All', TraceTarget: target, TraceCacheMode: '0' };
  // O backup é salvo antes de gravar e nunca recebe os nossos próprios valores.
  for (const { version, config } of configs) {
    // Qualquer destino de ingestão nosso conta, mesmo com domínio ou segredo antigos.
    if (isOurs(config)) continue;
    await saveBackup(db, botId, version, JSON.stringify(pick(config)));
  }
  if (running) {
    const settings = traceSettings(running.application);
    if (!isOurs(settings)) {
      await saveBackup(db, botId, 'application', JSON.stringify(pick(settings)));
      await saveBackup(db, botId, 'application-document', encryptSecret(running.application, botId));
    }
  }
  for (const { version, config } of configs) await store.write(version, { ...config, ...ours });
  if (running) {
    const settings = { ...traceSettings(running.application), ...ours };
    await replaceRunning(store, running, withTraceSettings(running.application, settings));
  }
}

export async function disableTracing(db: Db, store: ConfigStore, botId: string, target: string) {
  await ensureSchema(db);
  const configs = await readBoth(store);
  const running = await store.readRunning();
  if (running) {
    const settings = traceSettings(running.application);
    // Se outra pessoa trocou o destino depois da ativação, não sobrescreve.
    if (settings.TraceTarget === target) {
      const original =
        (await findBackup(db, botId, 'application')) ?? (await findBackup(db, botId, 'published')) ?? {};
      await replaceRunning(store, running, withTraceSettings(running.application, { ...without(settings), ...original }));
      await dropBackup(db, botId, 'application');
    }
  }
  for (const { version, config } of configs) {
    if (config.TraceTarget !== target) continue;
    const original = (await findBackup(db, botId, version)) ?? {};
    await store.write(version, { ...without(config), ...original });
    // Só descarta o backup do que foi de fato restaurado.
    await dropBackup(db, botId, version);
  }
}

const BOTS_PER_BATCH = 5;

export async function forEachBot(
  botIds: string[],
  run: (botId: string) => Promise<{ working: boolean; published: boolean }>,
): Promise<BulkTracingResult[]> {
  const runOne = async (botId: string): Promise<BulkTracingResult> => {
    try {
      return { botId, ...(await run(botId)) };
    } catch (error) {
      const message = error instanceof HttpError ? error.message : 'Falha ao falar com o Blip';
      return { botId, working: false, published: false, error: message };
    }
  };
  const results: BulkTracingResult[] = [];
  for (let start = 0; start < botIds.length; start += BOTS_PER_BATCH) {
    results.push(...(await Promise.all(botIds.slice(start, start + BOTS_PER_BATCH).map(runOne))));
  }
  return results;
}
