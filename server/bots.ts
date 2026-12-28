import type { Json } from '../shared/trace.js';
import type { Bot } from '../shared/types.js';
import type { BotConnector, BotCredentials, ConfigStore } from './blip.js';
import { decryptSecret, encryptSecret } from './crypto.js';
import type { Db } from './db.js';
import { HttpError, INGEST_PATH } from './env.js';
import { ensureSchema } from './schema.js';

const BOT_ID = /^(?!\.+$)[a-z0-9_.-]{1,100}$/;
const TENANT = /^([a-z0-9-]{1,63})?$/;
const AUTHORIZATION_KEY = /^Key [A-Za-z0-9+/=_-]{1,500}$/;

interface BotRow {
    bot_id: string;
    name: string;
    tenant: string;
    authorization_key: string;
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

async function findRow(db: Db, botId: string): Promise<BotRow | undefined> {
    await ensureSchema(db);
    const { rows } = await db.query<BotRow>('SELECT * FROM bots WHERE bot_id = $1', [botId]);
    return rows[0];
}

export const botExists = async (db: Db, botId: string) => Boolean(await findRow(db, botId));

export async function findBot(db: Db, botId: string): Promise<BotCredentials> {
    const row = await findRow(db, botId);
    if (!row) throw new HttpError(404, 'Bot não cadastrado');
    return { botId, tenant: row.tenant, authorizationKey: decryptSecret(row.authorization_key, botId) };
}

export async function listBots(db: Db): Promise<Bot[]> {
    await ensureSchema(db);
    const { rows } = await db.query<BotRow>('SELECT bot_id, name, tenant FROM bots ORDER BY name, bot_id');
    return rows.map((row) => ({ botId: row.bot_id, name: row.name, tenant: row.tenant }));
}

export async function createBot(db: Db, input: Json, connect: BotConnector): Promise<void> {
    const botId = textField(input, 'botId');
    if (!BOT_ID.test(botId)) throw new HttpError(400, 'Identificador do bot inválido');
    const name = validName(input);
    const tenant = validTenant(input);
    const authorizationKey = validAuthorizationKey(textField(input, 'authorizationKey'));
    if (await botExists(db, botId)) throw new HttpError(409, 'Bot já cadastrado');
    await connect({ botId, tenant, authorizationKey }).read('working');
    const { rows } = await db.query(
        `INSERT INTO bots (bot_id, name, tenant, authorization_key) VALUES ($1, $2, $3, $4)
         ON CONFLICT (bot_id) DO NOTHING RETURNING bot_id`,
        [botId, name, tenant, encryptSecret(authorizationKey, botId)],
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
    await connect({ botId, tenant, authorizationKey }).read('working');
    await db.query('UPDATE bots SET name = $2, tenant = $3, authorization_key = $4 WHERE bot_id = $1', [
        botId,
        name,
        tenant,
        encryptSecret(authorizationKey, botId),
    ]);
}

async function isSendingTraces(store: ConfigStore): Promise<boolean> {
    const configs = await Promise.all([store.read('working'), store.read('published')]);
    return configs.some((config) => String(config.TraceTarget ?? '').includes(INGEST_PATH));
}

export async function deleteBot(db: Db, botId: string, connect: BotConnector): Promise<void> {
    const store = connect(await findBot(db, botId));
    const isSending = await isSendingTraces(store).catch(() => {
        throw new HttpError(409, 'Não foi possível confirmar no Blip que o tracing está inativo');
    });
    if (isSending) {
        throw new HttpError(409, 'O bot ainda envia traces para o Beholder. Ative e desative o tracing antes de excluir.');
    }
    await db.query('DELETE FROM traces WHERE bot_id = $1', [botId]);
    await db.query('DELETE FROM tracing_backup WHERE bot_id = $1', [botId]);
    await db.query('DELETE FROM bots WHERE bot_id = $1', [botId]);
}
