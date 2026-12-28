import { memo } from 'react';
import type { TraceSummary } from '../shared/types';

export const ms = (value: number | null) => (value === null ? '—' : `${Math.round(value)} ms`);

interface Props {
  trace: TraceSummary;
  onSelect: (block: number) => void;
}

export const TraceCard = memo(
  function TraceCard({ trace, onSelect }: Props) {
    return (
      <article className={trace.error ? 'trace error' : 'trace'}>
        <header>
          <strong>{trace.input || '(sem texto)'}</strong>
          <span>{trace.user || '(usuário desconhecido)'}</span>
          <time dateTime={trace.receivedAt}>{new Date(trace.receivedAt).toLocaleString('pt-BR')}</time>
          <span>{ms(trace.elapsedMs)}</span>
          {trace.error && <span className="badge">erro</span>}
        </header>
        <ol className="blocks">
          {trace.blocks.map((block, index) => (
            <li key={index}>
              <button className={block.error ? 'error' : ''} onClick={() => onSelect(index)}>
                <span>{block.name}</span>
                <small>
                  {ms(block.elapsedMs)}
                  {block.error && ' · erro'}
                </small>
              </button>
            </li>
          ))}
        </ol>
        <button className="link" onClick={() => onSelect(-1)}>
          JSON bruto
        </button>
      </article>
    );
  },
  (a, b) => a.trace === b.trace,
);
