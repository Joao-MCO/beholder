import type { TracePage, TraceSummary } from '../shared/types';
import { fetchSince, mergeTraces } from './live';

const POLL_INTERVAL_MS = 3_000;
const MIN_SEARCH_LENGTH = 3;
const CLOCK_SKEW_MARGIN_MS = 5 * 60_000;

export interface Filters {
    user?: string;
    channel?: string;
    from?: string;
    to?: string;
    errorsOnly?: boolean;
    block?: string;
    text?: string;
    bot?: string;
}

export interface FeedState {
    items: TraceSummary[];
    hasMore: boolean;
}

export interface FeedOptions {
    botId: string;
    isRouter?: boolean;
    filters: Filters;
    fetchPage: (path: string) => Promise<TracePage>;
    onChange: (state: FeedState) => void;
    onError: (message: string) => void;
    isPaused?: () => boolean;
}

function tracesPath(
    { botId, isRouter, filters }: Pick<FeedOptions, 'botId' | 'isRouter' | 'filters'>,
    cursor: Record<string, string> = {},
) {
    const params = new URLSearchParams({ ...cursor, [isRouter ? 'router' : 'bot']: botId });
    if (isRouter && filters.bot) params.set('bot', filters.bot);
    if (filters.user) params.set('user', filters.user);
    if (filters.channel) params.set('channel', filters.channel);
    if (filters.from) params.set('from', new Date(filters.from).toISOString());
    if (filters.to) params.set('to', new Date(filters.to).toISOString());
    if (filters.errorsOnly) params.set('errors', '1');
    if (filters.block) params.set('block', filters.block);
    if (filters.text && filters.text.length >= MIN_SEARCH_LENGTH) params.set('text', filters.text);
    return `traces?${params}`;
}

export function startTraceFeed({ botId, isRouter, filters, fetchPage, onChange, onError, isPaused }: FeedOptions) {
    const source = { botId, isRouter, filters };
    let state: FeedState = { items: [], hasMore: false };
    let isStopped = false;
    let isLoaded = false;
    const emptySince = filters.text ? Date.now() - CLOCK_SKEW_MARGIN_MS : 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function publish(next: FeedState) {
        if (isStopped) return;
        state = next;
        onChange(state);
    }

    function report(error: unknown) {
        if (!isStopped) onError(error instanceof Error ? error.message : 'Falha na consulta');
    }

    async function poll() {
        try {
            if (!isLoaded) {
                const page = await fetchPage(tracesPath(source));
                isLoaded = true;
                publish({ items: page.items, hasMore: page.hasMore });
            } else if (!isPaused?.()) {
                const fetchCursor = (cursor: Record<string, string>) => fetchPage(tracesPath(source, cursor));
                const found = await fetchSince(state.items, fetchCursor, emptySince);
                publish({ ...state, items: mergeTraces(state.items, found) });
            }
            if (!isStopped) onError('');
        } catch (error) {
            report(error);
        }
        if (!isStopped) timer = setTimeout(poll, POLL_INTERVAL_MS);
    }

    async function loadOlder() {
        const oldest = state.items.at(-1);
        if (!oldest) return;
        try {
            const cursor = { beforeAt: oldest.receivedAt, beforeId: oldest.id };
            const page = await fetchPage(tracesPath(source, cursor));
            publish({ items: mergeTraces(state.items, page.items), hasMore: page.hasMore });
        } catch (error) {
            report(error);
        }
    }

    function stop() {
        isStopped = true;
        clearTimeout(timer);
    }

    void poll();
    return { loadOlder, stop };
}
