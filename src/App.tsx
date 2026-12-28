import { useEffect, useState } from 'react';
import type { TraceSummary } from '../shared/types';
import { TraceCard } from './TraceCard';
import { TraceDetail } from './TraceDetail';
import { TracingControl } from './TracingControl';
import { useTraces, type Filters } from './useTraces';

const NO_FILTERS: Filters = { user: '', channel: '', from: '', to: '', errorsOnly: false };

export function App() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [userText, setUserText] = useState('');
  const [channels, setChannels] = useState<string[]>([]);
  const [selected, setSelected] = useState<{ trace: TraceSummary; block: number }>();
  const { items, hasMore, error, loading, loadOlder } = useTraces(filters);

  // Espera a digitação parar antes de consultar.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((f) => (f.user === userText ? f : { ...f, user: userText }));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [userText]);

  useEffect(() => {
    setChannels((known) => {
      const next = new Set([...known, ...items.map((t) => t.channel).filter(Boolean)]);
      return next.size === known.length ? known : [...next].sort();
    });
  }, [items]);

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <main>
      <header>
        <h1>Beholder</h1>
        <TracingControl />
      </header>

      <fieldset className="filters">
        <legend>Filtros</legend>
        <label>
          ID do usuário
          <input type="search" value={userText} onChange={(e) => setUserText(e.target.value)} />
        </label>
        <label>
          Canal
          <select value={filters.channel} onChange={(e) => set({ channel: e.target.value })}>
            <option value="">Todos</option>
            {channels.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          De
          <input type="datetime-local" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label>
          Até
          <input type="datetime-local" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={filters.errorsOnly} onChange={(e) => set({ errorsOnly: e.target.checked })} />
          Só com erro
        </label>
      </fieldset>

      {error && <p role="alert">{error}</p>}
      {loading && <p className="center">Carregando…</p>}
      {!loading && items.length === 0 && <p className="center">Nenhum trace nos últimos 7 dias para estes filtros.</p>}

      {items.map((trace) => (
        <TraceCard key={trace.id} trace={trace} onSelect={(block) => setSelected({ trace, block })} />
      ))}
      {hasMore && <button onClick={loadOlder}>Carregar mais antigos</button>}

      {selected && <TraceDetail {...selected} onClose={() => setSelected(undefined)} />}
    </main>
  );
}
