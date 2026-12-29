import { describe, expect, it, vi } from 'vitest';

interface PageEvent {
    source: unknown;
    data: unknown;
}

describe('bridge between the page and the extension', () => {
    it('forwards only messages from its own window and answers them', async () => {
        let receive: (event: PageEvent) => void = () => {};
        const page = {
            addEventListener: (_type: string, listener: (event: PageEvent) => void) => (receive = listener),
            postMessage: vi.fn(),
        };
        const sendMessage = vi.fn((_message: unknown, reply: (answer: unknown) => void) => reply({ value: true }));
        vi.stubGlobal('window', page);
        vi.stubGlobal('location', { origin: 'https://sharkdev.blip.ai' });
        vi.stubGlobal('chrome', { runtime: { sendMessage } });
        await import('./bridge.js');

        const data = { type: 'beholder-call', id: '1', message: { type: 'session' } };
        receive({ source: {}, data });
        receive({ source: page, data: { type: 'other' } });
        expect(sendMessage).not.toHaveBeenCalled();

        receive({ source: page, data });
        expect(sendMessage).toHaveBeenCalledWith(data.message, expect.any(Function));
        expect(page.postMessage).toHaveBeenCalledWith(
            { type: 'beholder-answer', id: '1', response: { value: true } },
            'https://sharkdev.blip.ai',
        );
        vi.unstubAllGlobals();
    });
});
