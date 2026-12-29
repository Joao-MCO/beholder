import { randomUUID } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { field, isObject, list, text, type Json } from '../shared/trace.js';
import type { BotSuggestion, ContextVariable, UserContact } from '../shared/types.js';
import { HttpError } from './env.js';

export type Version = 'working' | 'published';

export interface RunningConfiguration {
    owner: string;
    caller: string;
    template?: string;
    application: string;
}

export interface ConfigStore {
    read(version: Version): Promise<Json>;
    write(version: Version, config: Json): Promise<void>;
    readRunning(): Promise<RunningConfiguration | null>;
    writeRunning(running: RunningConfiguration): Promise<void>;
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

const CONFIGURATIONS = 'postmaster@msging.net';

function runningConfiguration(resource: unknown): RunningConfiguration | null {
    const items = list(field(resource, 'items'));
    const named = (name: string) => items.find((item) => field(item, 'name') === name);
    const application = named('Application');
    if (!application) return null;
    const template = named('Template');
    return {
        owner: text(field(application, 'owner')),
        caller: text(field(application, 'caller')),
        template: template ? text(field(template, 'value')) : undefined,
        application: text(field(application, 'value')),
    };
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
    async readRunning() {
        const uri = `lime://${credentials.botId}@msging.net/configuration/caller`;
        const resource = await runCommand(credentials, { method: 'get', to: CONFIGURATIONS, uri }).catch(
            emptyWhenNeverSaved,
        );
        return runningConfiguration(resource);
    },
    async writeRunning({ owner, caller, template, application }) {
        await runCommand(credentials, {
            method: 'set',
            to: CONFIGURATIONS,
            uri: `lime://${owner}/configuration?caller=${encodeURIComponent(caller)}`,
            type: 'application/json',
            resource: { Template: template, Application: application },
        });
    },
    async services(routerId) {
        const resource = await runCommand(credentials, { method: 'get', uri: ROUTER_CONTEXT_URI }).catch(
            emptyWhenNeverSaved,
        );
        return routerServices(resource, routerId);
    },
});

export interface ContactStore {
    variables(identity: string): Promise<ContextVariable[]>;
    setVariable(identity: string, variable: ContextVariable): Promise<void>;
    deleteVariable(identity: string, name: string): Promise<void>;
    contact(identity: string): Promise<UserContact | null>;
    saveContact(contact: UserContact): Promise<void>;
}

export type ContactConnector = (credentials: BotCredentials) => ContactStore;

const BUILDER = 'postmaster@builder.msging.net';
const CRM = 'postmaster@crm.msging.net';

const variableUri = (identity: string, name: string) =>
    `/contexts/${identity}/${encodeURIComponent(name).replaceAll('%40', '@')}`;

function userContact(resource: unknown, identity: string): UserContact {
    const extras = field(resource, 'extras');
    return {
        identity,
        name: text(field(resource, 'name')),
        email: text(field(resource, 'email')),
        phoneNumber: text(field(resource, 'phoneNumber')),
        extras: isObject(extras)
            ? Object.fromEntries(Object.entries(extras).map(([key, value]) => [key, text(value)]))
            : {},
    };
}

export const blipContact: ContactConnector = (credentials) => ({
    async variables(identity) {
        const uri = `/contexts/${identity}?withContextValues=true`;
        const resource = await runCommand(credentials, { method: 'get', to: BUILDER, uri }).catch(emptyWhenNeverSaved);
        return list(field(resource, 'items')).map((item) => ({
            name: text(field(item, 'name')),
            type: text(field(item, 'type')) || 'text/plain',
            value: text(field(item, 'value')),
        }));
    },
    async setVariable(identity, { name, value, type }) {
        const resource: unknown = type.includes('json') ? JSON.parse(value) : value;
        const uri = variableUri(identity, name);
        await runCommand(credentials, { method: 'set', to: BUILDER, uri, type, resource });
    },
    async deleteVariable(identity, name) {
        const uri = variableUri(identity, name);
        await runCommand(credentials, { method: 'delete', to: BUILDER, uri }).catch(emptyWhenNeverSaved);
    },
    async contact(identity) {
        const resource = await runCommand(credentials, { method: 'get', to: CRM, uri: `/contacts/${identity}` }).catch(
            (error) => {
                emptyWhenNeverSaved(error);
                return null;
            },
        );
        return resource ? userContact(resource, identity) : null;
    },
    async saveContact(contact) {
        const filled = Object.fromEntries(Object.entries(contact).filter(([, value]) => value !== ''));
        await runCommand(credentials, {
            method: 'merge',
            to: CRM,
            uri: '/contacts',
            type: 'application/vnd.lime.contact+json',
            resource: filled,
        });
    },
});
