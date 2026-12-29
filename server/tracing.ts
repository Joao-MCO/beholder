import type { Json } from '../shared/trace.js';
import type { BulkTracingResult } from '../shared/types.js';
import type { ConfigStore, Version } from './blip.js';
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

export async function tracingStatus(store: ConfigStore, target: string) {
  const [working, published] = (await readBoth(store)).map(({ config }) => config.TraceTarget === target);
  return { working, published };
}

export async function enableTracing(db: Db, store: ConfigStore, botId: string, target: string) {
  await ensureSchema(db);
  const configs = await readBoth(store);
  // O backup é salvo antes de gravar e nunca recebe os nossos próprios valores.
  for (const { version, config } of configs) {
    // Qualquer destino de ingestão nosso conta, mesmo com domínio ou segredo antigos.
    if (String(config.TraceTarget ?? '').includes(INGEST_PATH)) continue;
    await db.query(
      `INSERT INTO tracing_backup (bot_id, version, original) VALUES ($1, $2, $3)
       ON CONFLICT (bot_id, version) DO UPDATE SET original = EXCLUDED.original`,
      [botId, version, JSON.stringify(pick(config))],
    );
  }
  for (const { version, config } of configs) {
    await store.write(version, {
      ...config,
      TraceTargetType: 'Http',
      TraceMode: 'All',
      TraceTarget: target,
      TraceCacheMode: '0',
    });
  }
}

export async function disableTracing(db: Db, store: ConfigStore, botId: string, target: string) {
  await ensureSchema(db);
  const configs = await readBoth(store);
  for (const { version, config } of configs) {
    // Se outra pessoa trocou o destino depois da ativação, não sobrescreve.
    if (config.TraceTarget !== target) continue;
    const { rows } = await db.query<{ original: string }>(
      'SELECT original FROM tracing_backup WHERE bot_id = $1 AND version = $2',
      [botId, version],
    );
    const original = rows[0] ? (JSON.parse(rows[0].original) as Json) : {};
    await store.write(version, { ...without(config), ...original });
    // Só descarta o backup do que foi de fato restaurado.
    await db.query('DELETE FROM tracing_backup WHERE bot_id = $1 AND version = $2', [botId, version]);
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
