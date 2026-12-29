import type { Json } from '../shared/trace.js';
import type { Bot, BotEnvironment } from '../shared/types.js';
import type { BotConnector, BotCredentials, ConfigStore } from './blip.js';
import { decryptSecret, encryptSecret } from './crypto.js';
import type { Db } from './db.js';
import { HttpError, INGEST_PATH } from './env.js';
import { ensureSchema } from './schema.js';
import { readRunningSettings } from './tracing.js';

const BOT_ID = /^(?!\.+$)[a-z0-9_.-]{1,100}$/;
const TENANT = /^([a-z0-9-]{1,63})?$/;
const AUTHORIZATION_KEY = /^Key [A-Za-z0-9+/=_-]{1,500}$/;

interface BotRow {
    bot_id: string;
    name: string;
    tenant: string;
    authorization_key: string;
    router_id: string | null;
    environment: BotEnvironment | null;
}

function textField(input: Json, field: string): string {
    const value = input[field];
    return typeof value === 'string' ? value.trim() : '';
}

function validName(input: Json): string {
    const name = textField(input, 'name');
    if (!name || name.length > 100) throw new HttpError(400, 'Informe um nome com até 100 caracteres');
    return name;
}

function validTenant(input: Json): string {
    const tenant = textField(input, 'tenant');
    if (!TENANT.test(tenant)) throw new HttpError(400, 'Tenant aceita só letras minúsculas, números e hífen');
    return tenant;
}

function validAuthorizationKey(authorizationKey: string): string {
    if (!AUTHORIZATION_KEY.test(authorizationKey)) throw new HttpError(400, 'A chave deve começar com "Key "');
    return authorizationKey;
}

function validEnvironment(input: Json): BotEnvironment | null {
    const environment = input.environment || null;
    if (environment === null || environment === 'production' || environment === 'test') return environment;
    throw new HttpError(400, 'Ambiente inválido');
}

async function findRow(db: Db, botId: string): Promise<BotRow | undefined> {
    await ensureSchema(db);
    const { rows } = await db.query<BotRow>('SELECT * FROM bots WHERE bot_id = $1', [botId]);
    return rows[0];
}

export async function subBotIds(db: Db, routerId: string): Promise<string[]> {
    await ensureSchema(db);
    const { rows } = await db.query<{ bot_id: string }>(
        'SELECT bot_id FROM bots WHERE router_id = $1 ORDER BY name, bot_id',
        [routerId],
    );
    return rows.map((row) => row.bot_id);
}

async function validRouterId(db: Db, botId: string, routerId: string): Promise<string | null> {
    if (!routerId) return null;
    if (routerId === botId) throw new HttpError(400, 'Um bot não pode ser o próprio roteador');
    const router = await findRow(db, routerId);
    if (!router) throw new HttpError(400, 'Roteador não cadastrado');
    if (router.router_id) throw new HttpError(400, 'O roteador escolhido é sub-bot de outro');
    if ((await subBotIds(db, botId)).length) throw new HttpError(400, 'Um roteador não pode ser sub-bot');
    return routerId;
}

export const botExists = async (db: Db, botId: string) => Boolean(await findRow(db, botId));

export async function findBot(db: Db, botId: string): Promise<BotCredentials> {
    const row = await findRow(db, botId);
    if (!row) throw new HttpError(404, 'Bot não cadastrado');
    return { botId, tenant: row.tenant, authorizationKey: decryptSecret(row.authorization_key, botId) };
}

export async function listBots(db: Db): Promise<Bot[]> {
    await ensureSchema(db);
    const { rows } = await db.query<BotRow>(
        'SELECT bot_id, name, tenant, router_id, environment FROM bots ORDER BY name, bot_id',
    );
    return rows.map((row) => ({
        botId: row.bot_id,
        name: row.name,
        tenant: row.tenant,
        routerId: row.router_id,
        environment: row.environment,
    }));
}

export async function createBot(db: Db, input: Json, connect: BotConnector): Promise<void> {
    const botId = textField(input, 'botId');
    if (!BOT_ID.test(botId)) throw new HttpError(400, 'Identificador do bot inválido');
    const name = validName(input);
    const tenant = validTenant(input);
    const authorizationKey = validAuthorizationKey(textField(input, 'authorizationKey'));
    const environment = validEnvironment(input);
    if (await botExists(db, botId)) throw new HttpError(409, 'Bot já cadastrado');
    const routerId = await validRouterId(db, botId, textField(input, 'routerId'));
    await connect({ botId, tenant, authorizationKey }).read('working');
    const { rows } = await db.query(
        `INSERT INTO bots (bot_id, name, tenant, authorization_key, router_id, environment) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (bot_id) DO NOTHING RETURNING bot_id`,
        [botId, name, tenant, encryptSecret(authorizationKey, botId), routerId, environment],
    );
    if (!rows.length) throw new HttpError(409, 'Bot já cadastrado');
}

export async function updateBot(db: Db, botId: string, input: Json, connect: BotConnector): Promise<void> {
    const current = await findBot(db, botId);
    const name = validName(input);
    const tenant = validTenant(input);
    const newKey = textField(input, 'authorizationKey');
    if (!newKey && tenant !== current.tenant) throw new HttpError(400, 'Informe a chave para trocar o tenant');
    const authorizationKey = newKey ? validAuthorizationKey(newKey) : current.authorizationKey;
    const routerId =
        'routerId' in input
            ? await validRouterId(db, botId, textField(input, 'routerId'))
            : ((await findRow(db, botId))?.router_id ?? null);
    const environment =
        'environment' in input ? validEnvironment(input) : ((await findRow(db, botId))?.environment ?? null);
    await connect({ botId, tenant, authorizationKey }).read('working');
    await db.query(
        'UPDATE bots SET name = $2, tenant = $3, authorization_key = $4, router_id = $5, environment = $6 WHERE bot_id = $1',
        [botId, name, tenant, encryptSecret(authorizationKey, botId), routerId, environment],
    );
}

type SendingState = 'sending' | 'idle' | 'unknown';

async function sendingState(store: ConfigStore): Promise<SendingState> {
    const reads = await Promise.allSettled([store.read('working'), store.read('published'), readRunningSettings(store)]);
    const isSending = reads.some(
        (read) => read.status === 'fulfilled' && String(read.value.TraceTarget ?? '').includes(INGEST_PATH),
    );
    if (isSending) return 'sending';
    return reads.every((read) => read.status === 'fulfilled') ? 'idle' : 'unknown';
}

async function assertNotSending(
    db: Db,
    botId: string,
    connect: BotConnector,
    message: string,
    isForced = false,
): Promise<void> {
    const state = await sendingState(connect(await findBot(db, botId)));
    if (state === 'sending') throw new HttpError(409, message);
    if (state === 'unknown' && !isForced) {
        throw new HttpError(502, `Não foi possível confirmar no Blip que o tracing de ${botId} está inativo`);
    }
}

export async function deleteBot(db: Db, botId: string, connect: BotConnector, isForced = false): Promise<void> {
    await assertNotSending(
        db,
        botId,
        connect,
        'O bot ainda envia traces para o Beholder. Ative e desative o tracing antes de excluir.',
        isForced,
    );
    for (const subBotId of await subBotIds(db, botId)) {
        const stillSending = `Desative o tracing de ${subBotId} antes de excluir o roteador.`;
        await assertNotSending(db, subBotId, connect, stillSending).catch((error) => {
            if (!(error instanceof HttpError) || error.status !== 502) throw error;
            throw new HttpError(409, `${error.message}. Exclua esse sub-bot antes do roteador.`);
        });
    }
    await db.query(
        `WITH unlinked AS (UPDATE bots SET router_id = NULL WHERE router_id = $1),
              removed_traces AS (DELETE FROM traces WHERE bot_id = $1),
              removed_backups AS (DELETE FROM tracing_backup WHERE bot_id = $1),
              removed_expiry AS (DELETE FROM tracing_expiry WHERE bot_id = $1)
         DELETE FROM bots WHERE bot_id = $1`,
        [botId],
    );
}
