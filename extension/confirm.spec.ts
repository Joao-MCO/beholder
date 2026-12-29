import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './lib.js';

const HTML = readFileSync(new URL('./confirm.html', import.meta.url), 'utf8');

async function openConfirmation(description: unknown) {
    const { window } = new JSDOM(HTML);
    const close = vi.fn();
    const sendMessage = vi.fn(async (message: { type: string }) => (message.type === 'describe' ? description : {}));
    vi.stubGlobal('document', window.document);
    vi.stubGlobal('window', { close });
    vi.stubGlobal('location', { search: '?id=pedido' });
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    vi.resetModules();
    await import('./confirm.js');
    await vi.waitFor(() => expect(window.document.getElementById('summary')?.textContent).not.toBe('Carregando…'));
    const element = (id: string) => window.document.getElementById(id) as HTMLButtonElement;
    const click = (id: string) => element(id).dispatchEvent(new window.MouseEvent('click'));
    return { element, click, close, sendMessage };
}

const request = {
    value: {
        router: 'rota',
        bots: [
            { botId: 'vendasprd', name: 'Vendas', tenant: 'contrato' },
            { botId: 'teste', name: 'Teste', tenant: '' },
        ],
    },
};

afterEach(() => vi.unstubAllGlobals());

describe('confirmation window', () => {
    it('lists the bots, warns about production and allows approving', async () => {
        const page = await openConfirmation(request);

        expect(page.element('summary').textContent).toBe('Roteador rota: 2 bot(s)');
        expect([...page.element('bots').children].map((item) => item.textContent)).toEqual([
            'Vendas (vendasprd, contrato)',
            'Teste (teste)',
        ]);
        expect(page.element('production').textContent).toBe('1 parecem ser de produção.');
        expect(page.element('production').hidden).toBe(false);
        expect(page.element('approve').disabled).toBe(false);
    });

    it('shows what an update changes and trusts the registered environment', async () => {
        const existing = { name: 'Atual', tenant: 'antigo', routerId: null, environment: 'test' };
        const page = await openConfirmation({
            value: { router: 'rota', bots: [{ botId: 'vendasprd', name: 'Vendas', tenant: 'contrato', existing }] },
        });

        expect(page.element('bots').textContent).toBe(
            'Vendas (vendasprd, contrato): será atualizado, mantém o nome "Atual", roteador atual: nenhum, tenant atual: antigo',
        );
        expect(page.element('production').hidden).toBe(true);
    });

    it.each([
        ['approve', true],
        ['cancel', false],
    ])('sends the decision of the %s button and closes', async (button, approved) => {
        const page = await openConfirmation(request);
        page.click(button);

        await vi.waitFor(() => expect(page.close).toHaveBeenCalled());
        expect(page.sendMessage).toHaveBeenCalledWith({ type: 'decide', id: 'pedido', approved });
    });

    it('shows the error and keeps approving blocked', async () => {
        const page = await openConfirmation({ error: 'Pedido expirado' });

        expect(page.element('summary').textContent).toBe('Pedido expirado');
        expect(page.element('approve').disabled).toBe(true);
    });
});
