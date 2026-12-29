import { memo } from 'react';
import { inputLabel } from '../shared/trace';
import type { TraceSummary } from '../shared/types';

export const ms = (value: number | null) => (value === null ? '—' : `${Math.round(value)} ms`);

interface Props {
  trace: TraceSummary;
  botName?: string;
  onSelect: (block: number) => void;
}

export const TraceCard = memo(
  function TraceCard({ trace, botName, onSelect }: Props) {
    return (
      <article className={trace.error ? 'trace error' : 'trace'}>
        <header>
          {botName && <span className="badge-bot">{botName}</span>}
          <strong>{inputLabel(trace.input) || '(sem texto)'}</strong>
          <span>{trace.user || '(usuário desconhecido)'}</span>
          <time dateTime={trace.receivedAt}>{new Date(trace.receivedAt).toLocaleString('pt-BR')}</time>
          <span>{ms(trace.elapsedMs)}</span>
          {trace.error && <span className="badge">erro</span>}
          {trace.warning && <span className="badge warning">aviso</span>}
        </header>
        <ol className="blocks">
          {trace.blocks.map((block, index) => (
            <li key={index}>
              <button className={block.error ? 'error' : ''} onClick={() => onSelect(index)}>
                <span>{block.name}</span>
                <small>
                  {ms(block.elapsedMs)}
                  {block.error && ' · erro'}
                  {block.warning && ' · aviso'}
                </small>
              </button>
            </li>
          ))}
        </ol>
        <button className="link" onClick={() => onSelect(-1)}>
          {trace.actionCount ? `JSON e ações do trace (${trace.actionCount})` : 'JSON bruto'}
        </button>
      </article>
    );
  },
  (a, b) => a.trace === b.trace && a.botName === b.botName,
);
