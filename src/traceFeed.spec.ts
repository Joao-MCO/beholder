import { describe, expect, it, vi } from 'vitest';
import type { TracePage } from '../shared/types';
import { fetchSince } from './live';
import { startTraceFeed, type Filters } from './traceFeed';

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

describe('trace search', () => {
    it('does not rescan the whole history while a search has no results', async () => {
        const fetchPage = vi.fn(async () => ({ items: [], hasMore: false }));
        const cursors: Record<string, string>[] = [];

        await fetchSince([], async (cursor) => (cursors.push(cursor), fetchPage()), Date.parse('2026-12-29T12:00:00Z'));

        expect(cursors).toEqual([{ afterAt: '2026-12-29T12:00:00.000Z' }]);
    });

    it('sends the block and only a long enough text to the server', async () => {
        const pathFor = async (filters: Filters) => {
            const fetchPage = vi.fn<(path: string) => Promise<TracePage>>(async () => ({ items: [], hasMore: false }));
            startTraceFeed({ botId: 'bot', filters, fetchPage, onChange: () => {}, onError: () => {} }).stop();
            await vi.waitFor(() => expect(fetchPage).toHaveBeenCalled());
            return new URLSearchParams(fetchPage.mock.calls[0][0].split('?')[1]);
        };

        const searched = await pathFor({ block: 'Menu', text: 'erro' });
        expect([searched.get('block'), searched.get('text')]).toEqual(['Menu', 'erro']);
        expect((await pathFor({ text: 'ab' })).has('text')).toBe(false);
    });
});
