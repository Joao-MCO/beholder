import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './lib.js';

interface App {
    hasSession(): Promise<boolean>;
}

const realProbe = (globalThis as unknown as { beholderProbe: Record<string, unknown> }).beholderProbe;
const children = [{ shortName: 'vendas', longName: 'Vendas' }, { shortName: 'suporte' }];

async function openPanel(path = '/application/detail/rota/template/master', result: unknown = { status: 'denied' }) {
    const { window } = new JSDOM('<body></body>', { url: 'https://empresa.blip.ai' });
    const location = { pathname: path, origin: 'https://empresa.blip.ai' };
    const activateAll = vi.fn<(input: { children: unknown[]; router: string; app: App }) => Promise<unknown>>(
        async () => result,
    );
    const postMessage = vi.fn();
    Object.assign(window, { setInterval: vi.fn(), postMessage });
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', window.document);
    vi.stubGlobal('location', location);
    vi.stubGlobal('WebSocket', class {});
    vi.stubGlobal(
        'CSSStyleSheet',
        class {
            replaceSync() {}
        },
    );
    vi.stubGlobal('beholderProbe', {
        ...realProbe,
        activateAll,
        createSession: () => ({ request: async () => ({ resource: { children } }) }),
    });
    vi.resetModules();
    await import('./panel.js');
    window.dispatchEvent(new window.Event('DOMContentLoaded'));

    const host = window.document.body.firstElementChild as HTMLElement;
    const root = host.shadowRoot as ShadowRoot;
    const button = (label: string) =>
        [...root.querySelectorAll('button')].find((item) => item.textContent === label) as HTMLButtonElement;
    const output = () => root.querySelector('.output')?.textContent;
    const listSubBots = async () => {
        button('Listar sub-bots').click();
        await vi.waitFor(() => expect(output()).toBe('Sub-bots na lista: 2'));
    };
    return { window, host, root, button, output, listSubBots, activateAll, postMessage };
}

afterEach(() => vi.unstubAllGlobals());

describe('extension panel', () => {
    it('shows only on the router page', async () => {
        expect((await openPanel()).host.style.display).toBe('block');
        expect((await openPanel('/application/detail/rota/home')).host.style.display).toBe('none');
    });

    it('lists the sub-bots and allows activating only the marked ones', async () => {
        const panel = await openPanel();
        await panel.listSubBots();

        expect([...panel.root.querySelectorAll('label')].map((label) => label.textContent)).toEqual([
            ' Vendas (vendas)',
            ' suporte (suporte)',
        ]);
        expect(panel.button('Ativar marcados').disabled).toBe(true);

        (panel.root.querySelectorAll('input')[1] as HTMLInputElement).click();
        panel.button('Ativar marcados').click();

        await vi.waitFor(() => expect(panel.output()).toBe('Ativação cancelada.'));
        expect(panel.activateAll.mock.calls[0][0]).toMatchObject({ router: 'rota', children: [children[1]] });
    });

    it('starts as an icon, opens on click and minimizes without losing the list', async () => {
        const panel = await openPanel();
        const labelled = (label: string) =>
            panel.root.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement;
        const content = panel.root.querySelector('.panel') as HTMLElement;

        expect(content.hidden).toBe(true);
        expect(labelled('Abrir Beholder').hidden).toBe(false);
        expect(labelled('Abrir Beholder').querySelector('svg')).not.toBeNull();

        labelled('Abrir Beholder').click();
        expect(content.hidden).toBe(false);
        expect(labelled('Abrir Beholder').hidden).toBe(true);
        await panel.listSubBots();

        labelled('Minimizar').click();
        expect(content.hidden).toBe(true);
        expect(labelled('Abrir Beholder').hidden).toBe(false);
        expect(panel.root.querySelectorAll('label')).toHaveLength(2);
    });

    it('marks every sub-bot and summarizes the outcome', async () => {
        const result = { status: 'done', activated: ['Vendas'], noAccess: [], failed: [{ name: 'suporte', message: 'x' }] };
        const panel = await openPanel(undefined, result);
        await panel.listSubBots();

        panel.button('Marcar todos').click();
        panel.button('Ativar marcados').click();

        await vi.waitFor(() => expect(panel.output()).toBe('Ativados: 1\nSem acesso: 0\nFalharam: 1\nsuporte: x'));
    });

    it('asks the extension through the page and resolves with its answer', async () => {
        const panel = await openPanel();
        await panel.listSubBots();
        panel.button('Marcar todos').click();
        panel.button('Ativar marcados').click();
        await vi.waitFor(() => expect(panel.activateAll).toHaveBeenCalled());

        const answer = panel.activateAll.mock.calls[0][0].app.hasSession();
        const [{ id, message }] = panel.postMessage.mock.calls[0];
        const data = { type: 'beholder-answer', id, response: { value: true } };
        panel.window.dispatchEvent(new panel.window.MessageEvent('message', { data, source: panel.window as never }));

        expect(message).toEqual({ type: 'session' });
        await expect(answer).resolves.toBe(true);
    });
});
