import { useEffect, useState } from 'react';
import type { Bot, TraceSummary } from '../shared/types';
import { TraceCard } from './TraceCard';
import { TraceDetail } from './TraceDetail';
import { UserPanel } from './UserPanel';
import type { Filters } from './traceFeed';
import { useTraces } from './useTraces';

const NO_FILTERS = { user: '', channel: '', from: '', to: '', errorsOnly: false, bot: '' };

export function Monitor({ botId, subBots = [] }: { botId: string; subBots?: Bot[] }) {
  const isRouter = subBots.length > 0;
  const botName = (id: string) => (isRouter ? (subBots.find((bot) => bot.botId === id)?.name ?? id) : undefined);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [userText, setUserText] = useState('');
  const [channels, setChannels] = useState<string[]>([]);
  const [selected, setSelected] = useState<{ trace: TraceSummary; block: number }>();
  const [userOf, setUserOf] = useState<TraceSummary>();
  const [trackingMode, setTrackingMode] = useState(false);
  const [onlyTracked, setOnlyTracked] = useState(false);
  const { items, hasMore, error, isLoading, loadOlder } = useTraces(botId, filters, isRouter);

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
        {isRouter && (
          <label>
            Sub-bot
            <select value={filters.bot} onChange={(event) => set({ bot: event.target.value })}>
              <option value="">Todos</option>
              {subBots.map((bot) => (
                <option key={bot.botId} value={bot.botId}>
                  {bot.name}
                </option>
              ))}
            </select>
          </label>
        )}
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
        <button aria-pressed={trackingMode} onClick={() => setTrackingMode((isOn) => !isOn)}>
          Tracking Mode
        </button>
        {trackingMode && (
          <label className="check">
            <input type="checkbox" checked={onlyTracked} onChange={(event) => setOnlyTracked(event.target.checked)} />
            Só blocos com tracking
          </label>
        )}
      </fieldset>

      {error && <p role="alert">{error}</p>}
      {isLoading && <p className="center">Carregando…</p>}
      {!isLoading && items.length === 0 && <p className="center">Nenhum trace nos últimos 7 dias para estes filtros.</p>}

      {items.map((trace) => (
        <TraceCard
          key={trace.id}
          trace={trace}
          botName={botName(trace.botId)}
          trackingMode={trackingMode}
          onlyTracked={onlyTracked}
          onSelect={(block) => setSelected({ trace, block })}
          onUser={() => setUserOf(trace)}
        />
      ))}
      {hasMore && <button onClick={loadOlder}>Carregar mais antigos</button>}

      {userOf && <UserPanel trace={userOf} botName={botName(userOf.botId)} onClose={() => setUserOf(undefined)} />}
      {selected && <TraceDetail {...selected} onClose={() => setSelected(undefined)} />}
    </>
  );
}
