import { memo } from 'react';
import { inputLabel } from '../shared/trace';
import type { TraceSummary } from '../shared/types';
import { Trackings } from './Trackings';

export const ms = (value: number | null) => (value === null ? '—' : `${Math.round(value)} ms`);

interface Props {
  trace: TraceSummary;
  botName?: string;
  trackingMode: boolean;
  onlyTracked: boolean;
  onSelect: (block: number) => void;
  onUser: () => void;
  onTimeline: () => void;
}

export const TraceCard = memo(
  function TraceCard({ trace, botName, trackingMode, onlyTracked, onSelect, onUser, onTimeline }: Props) {
    return (
      <article className={trace.error ? 'trace error' : 'trace'}>
        <header>
          {botName && <span className="badge-bot">{botName}</span>}
          <strong>{inputLabel(trace.input) || '(sem texto)'}</strong>
          {trace.user ? (
            <button className="link" onClick={onUser} title="Contato e contexto">
              {trace.user}
            </button>
          ) : (
            <span>(usuário desconhecido)</span>
          )}
          {trace.user && (
            <button className="link" onClick={onTimeline}>
              Linha do tempo
            </button>
          )}
          <time dateTime={trace.receivedAt}>{new Date(trace.receivedAt).toLocaleString('pt-BR')}</time>
          <span>{ms(trace.elapsedMs)}</span>
          {trace.error && <span className="badge">erro</span>}
          {trace.warning && <span className="badge warning">aviso</span>}
        </header>
        {trackingMode && <Trackings items={trace.trackings} />}
        <ol className="blocks">
          {trace.blocks.map((block, index) =>
            trackingMode && onlyTracked && block.trackings?.length === 0 ? null : (
            <li key={index}>
              <button className={block.error ? 'error' : ''} onClick={() => onSelect(index)}>
                <span>{block.name}</span>
                <small>
                  {ms(block.elapsedMs)}
                  {block.error && ' · erro'}
                  {block.warning && ' · aviso'}
                </small>
              </button>
              {trackingMode && <Trackings items={block.trackings} />}
            </li>
            ),
          )}
        </ol>
        <button className="link" onClick={() => onSelect(-1)}>
          {trace.actionCount ? `JSON e ações do trace (${trace.actionCount})` : 'JSON bruto'}
        </button>
      </article>
    );
  },
  (a, b) =>
    a.trace === b.trace &&
    a.botName === b.botName &&
    a.trackingMode === b.trackingMode &&
    a.onlyTracked === b.onlyTracked,
);
