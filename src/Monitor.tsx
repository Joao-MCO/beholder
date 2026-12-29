import { useEffect, useState } from 'react';
import type { Bot, TraceSummary } from '../shared/types';
import { BlockErrors } from './BlockErrors';
import { TraceCard } from './TraceCard';
import { ConversationTimeline } from './ConversationTimeline';
import { TraceDetail } from './TraceDetail';
import { UserPanel } from './UserPanel';
import type { Filters } from './traceFeed';
import { useTraces } from './useTraces';

const NO_FILTERS = { user: '', channel: '', from: '', to: '', errorsOnly: false, bot: '', block: '', text: '' };

export function Monitor({ botId, subBots = [] }: { botId: string; subBots?: Bot[] }) {
  const isRouter = subBots.length > 0;
  const botName = (id: string) => (isRouter ? (subBots.find((bot) => bot.botId === id)?.name ?? id) : undefined);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [userText, setUserText] = useState('');
  const [blockText, setBlockText] = useState('');
  const [searchText, setSearchText] = useState('');
  const [showsBlockErrors, setShowsBlockErrors] = useState(false);
  const [channels, setChannels] = useState<string[]>([]);
  const [selected, setSelected] = useState<{ trace: TraceSummary; block: number }>();
  const [userOf, setUserOf] = useState<TraceSummary>();
  const [timelineUser, setTimelineUser] = useState('');
  const [trackingMode, setTrackingMode] = useState(false);
  const [onlyTracked, setOnlyTracked] = useState(false);
  const { items, hasMore, error, isLoading, loadOlder } = useTraces(botId, filters, isRouter);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => {
        const typed = { user: userText, block: blockText, text: searchText };
        const isSame = current.user === typed.user && current.block === typed.block && current.text === typed.text;
        return isSame ? current : { ...current, ...typed };
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [userText, blockText, searchText]);

  useEffect(() => {
    setChannels((known) => {
      const next = new Set([...known, ...items.map((trace) => trace.channel).filter(Boolean)]);
      return next.size === known.length ? known : [...next].sort();
    });
  }, [items]);

  const set = (patch: Filters) => setFilters((current) => ({ ...current, ...patch }));

  const errorSource = () => ({
    [isRouter ? 'router' : 'bot']: botId,
    ...(filters.bot && { bot: filters.bot }),
    ...(filters.from && { from: new Date(filters.from).toISOString() }),
    ...(filters.to && { to: new Date(filters.to).toISOString() }),
  });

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
          Bloco
          <input type="search" value={blockText} onChange={(event) => setBlockText(event.target.value)} />
        </label>
        <label>
          Texto no trace
          <input type="search" placeholder="3 letras ou mais" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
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
        <button onClick={() => setShowsBlockErrors(true)}>Erros por bloco</button>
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
          onTimeline={() => setTimelineUser(trace.user)}
        />
      ))}
      {hasMore && <button onClick={loadOlder}>Carregar mais antigos</button>}

      {showsBlockErrors && (
        <BlockErrors source={errorSource()} botName={botName} onSelect={setBlockText} onClose={() => setShowsBlockErrors(false)} />
      )}
      {timelineUser && (
        <ConversationTimeline
          user={timelineUser}
          source={{ [isRouter ? 'router' : 'bot']: botId }}
          botName={botName}
          onClose={() => setTimelineUser('')}
        />
      )}
      {userOf && <UserPanel trace={userOf} botName={botName(userOf.botId)} onClose={() => setUserOf(undefined)} />}
      {selected && <TraceDetail {...selected} onClose={() => setSelected(undefined)} />}
    </>
  );
}
