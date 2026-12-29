import { field, isObject, text, type Json } from '../shared/trace.js';
import type { ContactView, ContextVariable, UserContact } from '../shared/types.js';
import type { ContactConnector, ContactStore } from './blip.js';
import { botExists, findBot } from './bots.js';
import type { Db } from './db.js';
import { HttpError } from './env.js';
import { getPayload } from './traces.js';

const IDENTITY = /^[^\s/?#]{1,250}@[^\s/?#]{1,100}$/;
const DELETES_PER_BATCH = 5;
const MAX_RESET_ROUNDS = 20;
const MAX_NAME = 200;
const MAX_VALUE = 10_000;
const MAX_EXTRAS = 50;

interface Target {
    identity: string;
    owner: string;
}

async function targetOfTrace(db: Db, botId: string, id: string, at: Date): Promise<Target> {
    const payload = await getPayload(db, botId, id, at);
    if (payload === null) throw new HttpError(404, 'Trace não encontrado ou expirado');
    const parsed: unknown = JSON.parse(payload);
    const trace = Array.isArray(parsed) ? parsed[0] : parsed;
    const identity = text(field(trace, 'user')).split('/')[0];
    if (!IDENTITY.test(identity)) throw new HttpError(400, 'O trace não tem um usuário identificável');
    const declared = field(trace, 'owner');
    const owner = text(isObject(declared) ? field(declared, 'name') : declared).split('@')[0].toLowerCase();
    if (!owner || owner === botId) return { identity, owner: botId };
    if (!(await botExists(db, owner))) {
        throw new HttpError(409, `Os dados deste usuário são do bot ${owner}. Cadastre-o para acessá-los.`);
    }
    return { identity, owner };
}

function boundedText(input: Json, name: string, max: number): string {
    const value = input[name] ?? '';
    if (typeof value !== 'string' || value.length > max) throw new HttpError(400, `Campo ${name} inválido`);
    return value;
}

function variableName(input: Json): string {
    const name = boundedText(input, 'name', MAX_NAME).trim();
    if (!name || name === '.' || name === '..') throw new HttpError(400, 'Informe o nome da variável');
    return name;
}

function variableOf(input: Json): ContextVariable {
    const type = boundedText(input, 'type', MAX_NAME) || 'text/plain';
    const value = boundedText(input, 'value', MAX_VALUE);
    if (type.includes('json')) {
        try {
            JSON.parse(value);
        } catch {
            throw new HttpError(400, 'O valor precisa ser um JSON válido');
        }
    }
    return { name: variableName(input), value, type };
}

function contactOf(input: Json, identity: string): UserContact {
    const extras = input.extras ?? {};
    const entries = isObject(extras) ? Object.entries(extras) : [];
    const isValid =
        isObject(extras) &&
        entries.length <= MAX_EXTRAS &&
        entries.every(([key, value]) => key && typeof value === 'string' && value.length <= MAX_VALUE);
    if (!isValid) throw new HttpError(400, 'Extras inválidos');
    return {
        identity,
        name: boundedText(input, 'name', MAX_NAME),
        email: boundedText(input, 'email', MAX_NAME),
        phoneNumber: boundedText(input, 'phoneNumber', MAX_NAME),
        extras: extras as Record<string, string>,
    };
}

async function resetContext(store: ContactStore, identity: string): Promise<void> {
        const listNames = async () => (await store.variables(identity)).map((variable) => variable.name);
        let remaining = await listNames();
        for (let round = 0; round < MAX_RESET_ROUNDS && remaining.length; round++) {
                for (let start = 0; start < remaining.length; start += DELETES_PER_BATCH) {
                        const batch = remaining.slice(start, start + DELETES_PER_BATCH);
                        await Promise.allSettled(batch.map((name) => store.deleteVariable(identity, name)));
                }
                const before = remaining.join('\n');
                remaining = await listNames();
                if (remaining.join('\n') === before) break;
        }
        if (remaining.length) throw new HttpError(502, `${remaining.length} variável(is) não foram apagadas`);
}

const OPERATIONS: Record<string, (store: ContactStore, identity: string, input: Json) => Promise<void>> = {
    read: async () => {},
    setVariable: (store, identity, input) => store.setVariable(identity, variableOf(input)),
    deleteVariable: (store, identity, input) => store.deleteVariable(identity, variableName(input)),
    resetContext,
    saveContact: async (store, identity, input) => {
        const edited = contactOf(input, identity);
        const current = await store.contact(identity);
        await store.saveContact({ ...edited, extras: { ...current?.extras, ...edited.extras } });
    },
};

export async function contactOperation(
    db: Db,
    connect: ContactConnector,
    input: Json,
    trace: { botId: string; id: string; at: Date },
): Promise<ContactView> {
    const operation = text(input.operation);
    if (!Object.hasOwn(OPERATIONS, operation)) throw new HttpError(400, 'Operação inválida');
    const { identity, owner } = await targetOfTrace(db, trace.botId, trace.id, trace.at);
    const store = connect(await findBot(db, owner));
    await OPERATIONS[operation](store, identity, input);
    const [variables, contact] = await Promise.all([store.variables(identity), store.contact(identity)]);
    return { identity, owner, variables, contact };
}
