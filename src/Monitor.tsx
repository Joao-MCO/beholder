import { useEffect, useState } from 'react';
import type { TraceSummary } from '../shared/types';
import { TraceCard } from './TraceCard';
import { TraceDetail } from './TraceDetail';
import type { Filters } from './traceFeed';
import { useTraces } from './useTraces';

const NO_FILTERS = { user: '', channel: '', from: '', to: '', errorsOnly: false };

export function Monitor({ botId }: { botId: string }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [userText, setUserText] = useState('');
  const [channels, setChannels] = useState<string[]>([]);
  const [selected, setSelected] = useState<{ trace: TraceSummary; block: number }>();
  const { items, hasMore, error, isLoading, loadOlder } = useTraces(botId, filters);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => (current.user === userText ? current : { ...current, user: userText }));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [userText]);

  useEffect(() => {
    setChannels((known) => {
      const next = new Set([...known, ...items.map((trace) => trace.channel).filter(Boolean)]);
      return next.size === known.length ? known : [...next].sort();
    });
  }, [items]);

  const set = (patch: Filters) => setFilters((current) => ({ ...current, ...patch }));

  return (
    <>
      <fieldset className="filters">
        <legend>Filtros</legend>
        <label>
          ID do usuário
          <input type="search" value={userText} onChange={(event) => setUserText(event.target.value)} />
        </label>
        <label>
          Canal
          <select value={filters.channel} onChange={(event) => set({ channel: event.target.value })}>
            <option value="">Todos</option>
            {channels.map((channel) => (
              <option key={channel}>{channel}</option>
            ))}
          </select>
        </label>
        <label>
          De
          <input type="datetime-local" value={filters.from} onChange={(event) => set({ from: event.target.value })} />
        </label>
        <label>
          Até
          <input type="datetime-local" value={filters.to} onChange={(event) => set({ to: event.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={filters.errorsOnly} onChange={(event) => set({ errorsOnly: event.target.checked })} />
          Só com erro
        </label>
      </fieldset>

      {error && <p role="alert">{error}</p>}
      {isLoading && <p className="center">Carregando…</p>}
      {!isLoading && items.length === 0 && <p className="center">Nenhum trace nos últimos 7 dias para estes filtros.</p>}

      {items.map((trace) => (
        <TraceCard key={trace.id} trace={trace} onSelect={(block) => setSelected({ trace, block })} />
      ))}
      {hasMore && <button onClick={loadOlder}>Carregar mais antigos</button>}

      {selected && <TraceDetail botId={botId} {...selected} onClose={() => setSelected(undefined)} />}
    </>
  );
}
