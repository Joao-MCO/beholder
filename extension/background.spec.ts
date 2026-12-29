import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Sender {
    id: string;
    url: string;
    tab?: { id: number };
}

type Listener = (message: unknown, sender: Sender, reply: (answer: Answer) => void) => boolean;

interface Answer {
    value?: unknown;
    error?: string;
}

const EXTENSION = 'chrome-extension://beholder/';
const portal = (tabId = 1): Sender => ({ id: 'beholder', url: 'https://sharkdev.blip.ai/application', tab: { id: tabId } });
const confirmation: Sender = { id: 'beholder', url: `${EXTENSION}confirm.html?id=x` };

const listed = { botId: 'formdev', name: 'Form DEV', tenant: 'sharkdev' };
const activation = { type: 'activate', router: 'router', bot: { ...listed, authorizationKey: 'Key abc' } };
const authorization = { type: 'authorize', router: 'router', bots: [listed] };

let listener: Listener;
let closeWindow: (windowId: number) => void;
let openedUrls: string[];
let calledPaths: string[];
let registeredBots: object[];
let isAlreadyRegistered: boolean;

declare const chrome: { windows: { create(options: { url: string }): Promise<{ id: number }> } };

const send = (message: unknown, sender = portal()) =>
    new Promise<Answer>((resolve) => listener(message, sender, resolve));

async function authorize(approved: boolean) {
    const { value: id } = await send(authorization);
    await send({ type: 'decide', id, approved }, confirmation);
    return id;
}

beforeEach(async () => {
    vi.resetModules();
    const stored = new Map<string, unknown>();
    openedUrls = [];
    calledPaths = [];
    registeredBots = [];
    isAlreadyRegistered = false;
    vi.stubGlobal('importScripts', () => {});
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        const path = url.split('/api/')[1];
        if (path === 'bots' && init?.method === 'GET') return Response.json(registeredBots);
        calledPaths.push(path);
        if (path === 'bots' && isAlreadyRegistered) return Response.json({}, { status: 409 });
        return Response.json([{ working: true, published: true }]);
    });
    vi.stubGlobal('chrome', {
        runtime: {
            id: 'beholder',
            getURL: (path: string) => `${EXTENSION}${path}`,
            onMessage: { addListener: (added: Listener) => (listener = added) },
        },
        storage: {
            session: {
                get: async (key: string | null) =>
                    Object.fromEntries([...stored].filter(([name]) => key === null || name === key)),
                set: async (items: Record<string, unknown>) => {
                    for (const [name, item] of Object.entries(items)) stored.set(name, item);
                },
                remove: async (key: string) => {
                    stored.delete(key);
                },
            },
        },
        windows: {
            create: async ({ url }: { url: string }) => {
                openedUrls.push(url);
                return { id: openedUrls.length };
            },
            onRemoved: { addListener: (added: (windowId: number) => void) => (closeWindow = added) },
        },
    });
    await import('./app.js');
    await import('./background.js');
});

describe('activation approval', () => {
    it('refuses to activate without approval and never calls the app', async () => {
        expect(await send(activation)).toEqual({ error: 'Ativação não confirmada' });
        expect(calledPaths).toEqual([]);
    });

    it('opens its own window and lets the approved bot through only once', async () => {
        const id = await authorize(true);
        expect(openedUrls).toEqual([`${EXTENSION}confirm.html?id=${id}`]);
        expect((await send({ type: 'authorization', id })).value).toBe('approved');
        expect(await send(activation)).toEqual({ value: true });
        expect((await send(activation)).error).toBe('Ativação não confirmada');
    });

    it.each([
        ['another bot', { ...activation, bot: { ...activation.bot, botId: 'other' } }, portal()],
        ['another router', { ...activation, router: 'other' }, portal()],
        ['another tenant', { ...activation, bot: { ...activation.bot, tenant: 'other' } }, portal()],
        ['another tab', activation, portal(2)],
    ])('does not extend the approval to %s', async (_case, message, sender) => {
        await authorize(true);
        expect((await send(message, sender)).error).toBe('Ativação não confirmada');
        expect(calledPaths).toEqual([]);
    });

    it('expires after ten minutes', async () => {
        await authorize(true);
        vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000 + 1);
        expect((await send(activation)).error).toBe('Ativação não confirmada');
        vi.restoreAllMocks();
    });

    it('does not activate what the user refused', async () => {
        const id = await authorize(false);
        expect((await send({ type: 'authorization', id })).value).toBe('denied');
        expect((await send(activation)).error).toBe('Ativação não confirmada');
    });

    it('refuses a decision sent by the page', async () => {
        const { value: id } = await send(authorization);
        expect((await send({ type: 'decide', id, approved: true })).error).toBe('Mensagem recusada');
        expect((await send(activation)).error).toBe('Ativação não confirmada');
    });

    it('shows the pending request to the confirmation window only', async () => {
        const { value: id } = await send(authorization);
        expect((await send({ type: 'describe', id }, confirmation)).value).toEqual({ router: 'router', bots: [listed] });
        expect((await send({ type: 'describe', id })).error).toBe('Mensagem recusada');
    });

    it('tells the window which bots are already registered', async () => {
        const existing = { name: 'Nome atual', tenant: 'outro', routerId: 'antigo', environment: 'production' };
        registeredBots = [{ botId: 'formdev', ...existing }];
        const { value: id } = await send(authorization);
        expect((await send({ type: 'describe', id }, confirmation)).value).toEqual({
            router: 'router',
            bots: [{ ...listed, existing }],
        });
    });

    it('does not update a bot that was not approved as an update', async () => {
        await authorize(true);
        isAlreadyRegistered = true;
        expect((await send(activation)).error).toContain('já está cadastrado');
        expect(calledPaths).toEqual(['bots']);
    });

    it('does not open the window when the registered bots cannot be read', async () => {
        vi.stubGlobal('fetch', async () => Response.json({ error: 'Sem sessão' }, { status: 401 }));
        expect((await send(authorization)).error).toBe('Sem sessão');
        expect(openedUrls).toEqual([]);
    });

    it('allows one pending request per tab', async () => {
        await send(authorization);
        expect((await send(authorization)).error).toBe('Já há uma confirmação aberta');
        expect(openedUrls).toHaveLength(1);
    });

    it('does not stay pending when the window fails to open', async () => {
        const create = chrome.windows.create;
        chrome.windows.create = async () => {
            throw new Error('sem janela');
        };
        expect((await send(authorization)).error).toBe('sem janela');
        chrome.windows.create = create;
        expect((await send(authorization)).value).toBeDefined();
    });

    it('cancels the request when the window is closed', async () => {
        const { value: id } = await send(authorization);
        closeWindow(1);
        await vi.waitFor(async () => expect((await send({ type: 'authorization', id })).value).toBe('denied'));
        expect((await send(authorization)).value).toBeDefined();
    });
});
