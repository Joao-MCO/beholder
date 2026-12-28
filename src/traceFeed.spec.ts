import { describe, expect, it, vi } from 'vitest';
import type { TracePage } from '../shared/types';
import { startTraceFeed } from './traceFeed';

const page = (id: string): TracePage => ({
    hasMore: true,
    items: [{ id, receivedAt: '2026-01-01T00:00:00.000Z', user: '', channel: '', input: '', elapsedMs: null, error: false, blocks: [], botId: 'bot', warning: false, actionCount: 0 }],
});

function deferred() {
    let resolve!: (value: TracePage) => void;
    const promise = new Promise<TracePage>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}

describe('trace feed', () => {
    it('consulta o bot selecionado e entrega os traces', async () => {
        const fetchPage = vi.fn().mockResolvedValue(page('1'));
        const onChange = vi.fn();
        const feed = startTraceFeed({ botId: 'bot-a', filters: {}, fetchPage, onChange, onError: vi.fn() });
        await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
        feed.stop();
        expect(fetchPage.mock.calls[0][0]).toContain('bot=bot-a');
    });

    it('descarta a resposta atrasada do bot anterior', async () => {
        const pending = deferred();
        const onChange = vi.fn();
        const onError = vi.fn();
        const feed = startTraceFeed({ botId: 'bot-a', filters: {}, fetchPage: () => pending.promise, onChange, onError });
        feed.stop();
        pending.resolve(page('1'));
        await pending.promise;
        await Promise.resolve();
        expect(onChange).not.toHaveBeenCalled();
    });
});
