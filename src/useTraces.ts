import { useCallback, useEffect, useRef, useState } from 'react';
import type { TracePage } from '../shared/types';
import { api } from './api';
import { startTraceFeed, type FeedState, type Filters } from './traceFeed';

export function useTraces(botId: string, filters: Filters, isRouter = false) {
    const [state, setState] = useState<FeedState>();
    const [error, setError] = useState('');
    const feed = useRef<ReturnType<typeof startTraceFeed>>(undefined);

    useEffect(() => {
        setState(undefined);
        const current = startTraceFeed({
            botId,
            isRouter,
            filters,
            fetchPage: (path) => api<TracePage>(path),
            onChange: setState,
            onError: setError,
            isPaused: () => document.hidden,
        });
        feed.current = current;
        return current.stop;
    }, [botId, filters, isRouter]);

    const loadOlder = useCallback(() => feed.current?.loadOlder(), []);

    return {
        items: state?.items ?? [],
        hasMore: state?.hasMore ?? false,
        isLoading: !state && !error,
        error,
        loadOlder,
    };
}
