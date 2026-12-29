import { describe, expect, it, vi } from 'vitest';
import type { TracePage, TraceSummary } from '../shared/types';
import { loadTimeline } from './timeline';

const trace = (id: string, user: string, minute: string, botId = 'sub-a') =>
    ({ id, user, botId, receivedAt: `2026-12-29T12:${minute}:00.000Z` }) as TraceSummary;
const pageOf = (items: TraceSummary[], hasMore = false): TracePage => ({ items, hasMore });

describe('conversation timeline', () => {
    it('joins the sub-bots of the router in ascending order, only for that exact user', async () => {
        const fetchPage = vi.fn<(path: string) => Promise<TracePage>>(async () =>
            pageOf([
                trace('3', 'ana@0mn.io/web', '03', 'sub-b'),
                trace('2', 'mariana@0mn.io', '02'),
                trace('1', 'ana@0mn.io', '01'),
            ]),
        );

        const timeline = await loadTimeline(fetchPage, { router: 'rota' }, 'ana@0mn.io/outra');

        expect(timeline.traces.map((item) => item.id)).toEqual(['1', '3']);
        expect(timeline.isTruncated).toBe(false);
        expect(fetchPage.mock.calls[0][0]).toBe('traces?router=rota&user=ana%400mn.io');
    });

    it('follows the older pages and says when it stopped early', async () => {
        const fetchPage = vi.fn<(path: string) => Promise<TracePage>>(async () =>
            pageOf([trace('1', 'ana@0mn.io', '01')], true),
        );

        const timeline = await loadTimeline(fetchPage, { bot: 'bot' }, 'ana@0mn.io');

        expect(fetchPage).toHaveBeenCalledTimes(10);
        expect(new URLSearchParams(fetchPage.mock.calls[1][0].split('?')[1]).get('beforeId')).toBe('1');
        expect(timeline.isTruncated).toBe(true);
    });
});
