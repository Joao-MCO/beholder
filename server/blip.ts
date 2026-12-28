import { randomUUID } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { field, isObject, list, text, type Json } from '../shared/trace.js';
import type { BotSuggestion } from '../shared/types.js';
import { HttpError } from './env.js';

export type Version = 'working' | 'published';

export interface ConfigStore {
    read(version: Version): Promise<Json>;
    write(version: Version, config: Json): Promise<void>;
}

export interface BotCredentials {
    botId: string;
    tenant: string;
    authorizationKey: string;
}

export interface BotClient extends ConfigStore {
    services(routerId: string): Promise<BotSuggestion[]>;
}

export type BotConnector = (credentials: BotCredentials) => BotClient;

interface CommandResponse {
    status?: string;
    resource?: unknown;
    reason?: { code?: number };
}

const RESOURCE_NOT_FOUND = 67;

class CommandRefusedError extends HttpError {
    constructor(public code?: number) {
        super(502, `Comando recusado pelo Blip (código ${code ?? 'desconhecido'})`);
    }
}

const emptyWhenNeverSaved = (error: unknown) => {
    if (error instanceof CommandRefusedError && error.code === RESOURCE_NOT_FOUND) return {};
    throw error;
};

const commandsUrl = (tenant: string) => `https://${tenant ? `${tenant}.` : ''}http.msging.net/commands`;

const configurationUri = (version: Version) => `/buckets/blip_portal:builder_${version}_configuration`;

const ROUTER_CONTEXT_URI = '/buckets/bbd-router-context-v1';
const MAX_CONTEXT_BYTES = 5_000_000;

function routerServices(resource: unknown, routerId: string): BotSuggestion[] {
    try {
        const compressed = Buffer.from(text(field(resource, 'gz')), 'base64');
        const context: unknown = JSON.parse(gunzipSync(compressed, { maxOutputLength: MAX_CONTEXT_BYTES }).toString());
        return list(field(field(field(context, 'routers'), routerId), 'servicos'))
            .map((service) => ({ botId: text(field(service, 'b')), name: text(field(service, 'n')) }))
            .filter((suggestion) => suggestion.botId);
    } catch {
        return [];
    }
}

async function runCommand({ tenant, authorizationKey }: BotCredentials, command: Json): Promise<unknown> {
    const response = await fetch(commandsUrl(tenant), {
        method: 'POST',
        headers: { Authorization: authorizationKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: randomUUID(), ...command }),
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
    }).catch(() => {
        throw new HttpError(502, 'Não foi possível conectar ao Blip. Confira o tenant.');
    });
    if (!response.ok) throw new HttpError(502, `Blip respondeu HTTP ${response.status}`);
    const result = (await response.json()) as CommandResponse;
    if (result.status !== 'success') {
        throw new CommandRefusedError(result.reason?.code);
    }
    return result.resource;
}

export const blipConfig: BotConnector = (credentials) => ({
    async read(version) {
        const resource = await runCommand(credentials, { method: 'get', uri: configurationUri(version) }).catch(
            emptyWhenNeverSaved,
        );
        if (!isObject(resource)) throw new HttpError(502, `Configuração ${version} ilegível`);
        return resource;
    },
    async write(version, config) {
        await runCommand(credentials, {
            method: 'set',
            uri: configurationUri(version),
            type: 'application/json',
            resource: config,
        });
    },
    async services(routerId) {
        const resource = await runCommand(credentials, { method: 'get', uri: ROUTER_CONTEXT_URI }).catch(
            emptyWhenNeverSaved,
        );
        return routerServices(resource, routerId);
    },
});
