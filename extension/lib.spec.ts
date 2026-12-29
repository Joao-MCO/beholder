import { describe, expect, it, vi } from 'vitest';
import './app.js';
import './lib.js';

interface Command {
    method: string;
    uri: string;
    to?: string;
}

interface Probe {
    authorizationKey(shortName: string, accessKey: string): string;
    routerFromPath(pathname: string): string;
    findChildren(value: unknown): { shortName: string }[];
    listSources(router: string): Command[];
    applicationRequest(child: { shortName?: string; identity?: string }): Command;
    shortNameOf(child: { shortName?: string; identity?: string }): string;
    createSession(socketClass: unknown): { request(command: Command): Promise<{ status: string }> };
}

const probe = (globalThis as unknown as { beholderProbe: Probe }).beholderProbe;

class FakeSocket {
    sent: { id?: string; uri: string }[] = [];
    listeners: ((event: { data: string }) => void)[] = [];
    send(data: string) {
        this.sent.push(JSON.parse(data));
    }
    addEventListener(_type: string, listener: (event: { data: string }) => void) {
        this.listeners.push(listener);
    }
    receive(message: unknown) {
        this.listeners.forEach((listener) => listener({ data: JSON.stringify(message) }));
    }
}

describe('extension probe', () => {
    it('builds the Authorization key from the access key', () => {
        expect(probe.authorizationKey('meubot', btoa('senha'))).toBe(`Key ${btoa('meubot:senha')}`);
    });

    it('reads the router from the portal path', () => {
        expect(probe.routerFromPath('/application/detail/roteador1/home')).toBe('roteador1');
        expect(probe.routerFromPath('/application')).toBe('');
    });

    it('asks for the router configuration that carries the children', () => {
        expect(probe.listSources('rota')[0]).toEqual({
            method: 'get',
            to: 'postmaster@configurations.msging.net',
            uri: 'lime://rota@msging.net/configuration/caller',
        });
    });

    it('asks for each application by its full identity', () => {
        expect(probe.applicationRequest({ shortName: 'sub', identity: 'sub@msging.net' }).uri).toBe(
            '/applications/sub@msging.net',
        );
        expect(probe.applicationRequest({ shortName: 'sub' }).uri).toBe('/applications/sub@msging.net');
        expect(probe.shortNameOf({ identity: 'sub@msging.net' })).toBe('sub');
    });

    it('finds the children inside nested JSON strings', () => {
        const application = JSON.stringify({ settings: { children: [{ shortName: 'sub', identity: 'sub@msging.net' }] } });
        expect(probe.findChildren({ items: [{ value: application }] }).map((child) => child.shortName)).toEqual(['sub']);
        expect(probe.findChildren({ children: ['texto'] })).toEqual([]);
    });

    it('sends through the socket the portal already uses and matches the answer', async () => {
        const session = probe.createSession(FakeSocket);
        await expect(session.request({ method: 'get', uri: '/applications/a' })).rejects.toThrow();
        const socket = new FakeSocket();
        socket.send(JSON.stringify({ uri: '/blip-status', to: 'postmaster@portal.blip.ai' }));
        const answer = session.request({ method: 'get', uri: '/applications/a' });
        const { id, uri } = socket.sent.at(-1)!;
        expect(uri).toBe('/applications/a');
        socket.receive({ id, status: 'success' });
        expect((await answer).status).toBe('success');
    });
});

interface Bot {
    botId: string;
    name: string;
    tenant: string;
    authorizationKey: string;
}

interface AppClient {
    hasSession(): Promise<boolean>;
    activate(router: string, bot: Bot, registeredName?: string): Promise<void>;
}

interface Flow {
    subBotOf(child: object): { botId: string; name: string; tenant: string };
    needsConfirmation(child: object): boolean;
    uniqueChildren(children: object[]): { shortName: string }[];
    activateAll(options: object): Promise<{ status: string; activated: string[]; noAccess: string[]; failed: object[] }>;
}

interface AppModule {
    createApp(fetcher: unknown, baseUrl: string): AppClient;
    isPortalSender(url: string | undefined): boolean;
    isValidMessage(message: unknown): boolean;
}

const flow = (globalThis as unknown as { beholderProbe: Flow }).beholderProbe;
const appModule = (globalThis as unknown as { beholderApp: AppModule }).beholderApp;

const child = { shortName: 'formprd', identity: 'formprd@msging.net', longName: '[PRD] Formulario', tenantId: 'sharkdev' };
const bot: Bot = { botId: 'formdev', name: 'Form DEV', tenant: 'sharkdev', authorizationKey: 'Key abc' };
const fakeApp = (hasSession = true, isApproved = true) => ({
    hasSession: vi.fn(async () => hasSession),
    authorize: vi.fn(async () => isApproved),
    activate: vi.fn<(router: string, sent: Bot) => Promise<void>>(async () => undefined),
});

const childNamed = (shortName: string) => ({ shortName, identity: `${shortName}@msging.net`, tenantId: 'sharkdev' });
const portalWith = (keys: Record<string, string>) => ({
    request: vi.fn(async (command: Command) => {
        const botId = command.uri.split('/')[2].split('@')[0];
        if (botId === 'mudo') throw new Error('O portal não respondeu');
        return { status: 'success', resource: keys[botId] ? { accessKey: btoa(keys[botId]) } : {} };
    }),
});

describe('sub-bot activation on the portal page', () => {
    it('asks for login and fetches no key without an app session', async () => {
        const portal = portalWith({ formprd: 'secret' });
        const result = await flow.activateAll({ children: [child], router: 'router', portal, app: fakeApp(false) });
        expect(result.status).toBe('login');
        expect(portal.request).not.toHaveBeenCalled();
    });

    it('registers and activates a chosen sub-bot without a typed key', async () => {
        const portal = portalWith({ formprd: 'secret' });
        const app = fakeApp();
        const result = await flow.activateAll({ children: [child], router: 'router', portal, app });
        expect(result.activated).toEqual(['[PRD] Formulario']);
        expect(portal.request).toHaveBeenCalledTimes(1);
        expect(app.activate).toHaveBeenCalledWith('router', {
            botId: 'formprd',
            name: '[PRD] Formulario',
            tenant: 'sharkdev',
            authorizationKey: `Key ${btoa('formprd:secret')}`,
        });
    });

    it('activates the others when one has no access, one is silent and one is refused', async () => {
        const app = fakeApp();
        app.activate.mockImplementation(async (_router: string, sent: Bot) => {
            if (sent.botId === 'ruim') throw new Error('Recusado');
        });
        const children = ['um', 'semchave', 'mudo', 'ruim', 'dois'].map(childNamed);
        const portal = portalWith({ um: 'a', ruim: 'b', dois: 'c' });
        const result = await flow.activateAll({ children, router: 'router', portal, app });
        expect(result.activated).toEqual(['um', 'dois']);
        expect(result.noAccess).toEqual(['semchave']);
        expect(result.failed).toEqual([
            { name: 'mudo', message: 'O portal não respondeu' },
            { name: 'ruim', message: 'Recusado' },
        ]);
    });

    it('works in batches of five and reports the progress', async () => {
        const names = Array.from({ length: 12 }, (_, index) => `bot${index}`);
        let running = 0;
        let peak = 0;
        const app = fakeApp();
        app.activate.mockImplementation(async () => {
            peak = Math.max(peak, ++running);
            await new Promise((resolve) => setTimeout(resolve, 1));
            running -= 1;
        });
        const onProgress = vi.fn();
        const portal = portalWith(Object.fromEntries(names.map((name) => [name, 'k'])));
        await flow.activateAll({ children: names.map(childNamed), router: 'router', portal, app, onProgress });
        expect(peak).toBe(5);
        expect(onProgress.mock.calls).toEqual([[5, 12], [10, 12], [12, 12]]);
    });

    it('lists each bot only once', () => {
        const repeated = ['um', 'um', 'dois'].map(childNamed);
        expect(flow.uniqueChildren(repeated).map((item) => item.shortName)).toEqual(['um', 'dois']);
    });

    it('takes the tenant from the sub-bot and flags PRD', () => {
        expect(flow.subBotOf({ identity: 'x@msging.net' })).toEqual({ botId: 'x', name: 'x', tenant: '' });
        expect(flow.needsConfirmation(child)).toBe(true);
        expect(flow.needsConfirmation({ shortName: 'formdev' })).toBe(false);
    });
});

describe('activation confirmation', () => {
    it('asks for approval before fetching any key', async () => {
        const app = fakeApp(true, false);
        const portal = portalWith({ formprd: btoa('segredo') });
        const result = await flow.activateAll({ children: [child], router: 'router', portal, app });
        expect(result.status).toBe('denied');
        expect(app.authorize).toHaveBeenCalledWith('router', [
            { botId: 'formprd', name: '[PRD] Formulario', tenant: 'sharkdev' },
        ]);
        expect(portal.request).not.toHaveBeenCalled();
    });
});

describe('calls to the Beholder app', () => {
    const BASE = 'https://app.test';
    const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
    const activated = reply.bind(null, 200, [{ botId: 'formdev', working: true, published: true }]);
    const fetcherOf = (...responses: Response[]) =>
        vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => responses.shift() as Response);
    const callsOf = (fetcher: ReturnType<typeof fetcherOf>) =>
        fetcher.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url} ${init?.credentials}`);

    it('tells whether there is a session', async () => {
        expect(await appModule.createApp(fetcherOf(reply(200)), BASE).hasSession()).toBe(true);
        expect(await appModule.createApp(fetcherOf(reply(401)), BASE).hasSession()).toBe(false);
    });

    it('registers the sub-bot in the router and activates it', async () => {
        const fetcher = fetcherOf(reply(201), activated());
        await appModule.createApp(fetcher, BASE).activate('router', bot);
        expect(callsOf(fetcher)).toEqual([`POST ${BASE}/api/bots include`, `POST ${BASE}/api/tracing?router=router include`]);
        expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({ ...bot, routerId: 'router' });
        expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({ enabled: true, bots: ['formdev'] });
    });

    it('updates an approved sub-bot keeping the registered name and environment', async () => {
        const fetcher = fetcherOf(reply(409), reply(200), activated());
        await appModule.createApp(fetcher, BASE).activate('router', bot, 'Nome cadastrado');
        expect(callsOf(fetcher)[1]).toBe(`PUT ${BASE}/api/bots?bot=formdev include`);
        expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
            ...bot,
            name: 'Nome cadastrado',
            routerId: 'router',
        });
    });

    it('surfaces the app errors', async () => {
        const rejected = appModule.createApp(fetcherOf(reply(400, { error: 'Roteador não cadastrado' })), BASE);
        await expect(rejected.activate('router', bot)).rejects.toThrow('Roteador não cadastrado');
        const failed = reply(200, [{ botId: 'formdev', working: false, published: false, error: 'Recusado' }]);
        await expect(appModule.createApp(fetcherOf(reply(201), failed), BASE).activate('router', bot)).rejects.toThrow('Recusado');
    });

    it('accepts only well formed messages from the portal', () => {
        expect(appModule.isValidMessage({ type: 'session' })).toBe(true);
        expect(appModule.isValidMessage({ type: 'activate', router: 'router', bot })).toBe(true);
        expect(appModule.isValidMessage({ type: 'activate', router: 'router', bot: { botId: 'x' } })).toBe(false);
        expect(appModule.isValidMessage({ type: 'other' })).toBe(false);
        expect(appModule.isValidMessage(null)).toBe(false);
        expect(appModule.isPortalSender('https://sharkdev.blip.ai/application')).toBe(true);
        expect(appModule.isPortalSender('https://blip.ai.example.com/')).toBe(false);
        expect(appModule.isPortalSender(undefined)).toBe(false);
    });
});

describe('panel visibility', () => {
    const isRouterPage = (globalThis as unknown as { beholderProbe: { isRouterPage(pathname: string): boolean } })
        .beholderProbe.isRouterPage;

    it('shows the panel only on the router services page', () => {
        expect(isRouterPage('/application/detail/router/template/master/')).toBe(true);
        expect(isRouterPage('/application/detail/router/template/master')).toBe(true);
        expect(isRouterPage('/application/detail/bot/templates/builder/')).toBe(false);
        expect(isRouterPage('/')).toBe(false);
    });
});
