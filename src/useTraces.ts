import { useCallback, useEffect, useRef, useState } from 'react';
import type { TracePage, TraceSummary } from '../shared/types';
import { api } from './api';
import { fetchSince, mergeTraces } from './live';

const POLL_MS = 3_000;

export interface Filters {
  user: string;
  channel: string;
  from: string;
  to: string;
  errorsOnly: boolean;
}

function query(filters: Filters, cursor: Record<string, string> = {}) {
  const params = new URLSearchParams(cursor);
  if (filters.user) params.set('user', filters.user);
  if (filters.channel) params.set('channel', filters.channel);
  if (filters.from) params.set('from', new Date(filters.from).toISOString());
  if (filters.to) params.set('to', new Date(filters.to).toISOString());
  if (filters.errorsOnly) params.set('errors', '1');
  return `traces?${params}`;
}

export function useTraces(filters: Filters) {
  const [items, setItems] = useState<TraceSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const latest = useRef<TraceSummary[]>([]);
  latest.current = items;

  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : 'Falha na consulta'), []);

  const generation = useRef(0);

  useEffect(() => {
    const mine = ++generation.current;
    const stale = () => mine !== generation.current;
    let timer: number | undefined;
    let loaded = false;
    setItems([]);
    setHasMore(false);
    setLoading(true);

    async function tick() {
      try {
        if (!loaded) {
          const page = await api<TracePage>(query(filters));
          if (stale()) return;
          loaded = true;
          latest.current = page.items;
          setItems(page.items);
          setHasMore(page.hasMore);
          setLoading(false);
        } else if (!document.hidden) {
          const found = await fetchSince(latest.current, (cursor) => api<TracePage>(query(filters, cursor)));
          if (stale()) return;
          setItems((current) => mergeTraces(current, found));
        }
        setError('');
      } catch (e) {
        if (stale()) return;
        setLoading(false);
        fail(e);
      }
      timer = window.setTimeout(tick, POLL_MS);
    }

    void tick();
    return () => {
      generation.current++;
      window.clearTimeout(timer);
    };
  }, [filters, fail]);

  const loadOlder = useCallback(async () => {
    const oldest = latest.current.at(-1);
    if (!oldest) return;
    const mine = generation.current;
    try {
      const page = await api<TracePage>(query(filters, { beforeAt: oldest.receivedAt, beforeId: oldest.id }));
      if (mine !== generation.current) return;
      setItems((current) => mergeTraces(current, page.items));
      setHasMore(page.hasMore);
    } catch (e) {
      fail(e);
    }
  }, [filters, fail]);

  return { items, hasMore, error, loading, loadOlder };
}
