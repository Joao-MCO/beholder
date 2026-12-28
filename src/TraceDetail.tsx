import { useEffect, useRef, useState } from 'react';
import { actionsOf, blockName, field, list, millis, text } from '../shared/trace';
import type { TraceSummary } from '../shared/types';
import { api } from './api';
import { ms } from './TraceCard';

const LABELS: Record<string, string> = {
  executescript: 'Script',
  executescriptv2: 'Script',
  trackevent: 'TrackEvent',
  processhttp: 'Requisição HTTP',
};

const PHASES = { inputActions: 'Entrada', outputActions: 'Saída' };

const Raw = ({ value }: { value: unknown }) => <pre>{JSON.stringify(value, null, 2)}</pre>;

interface Props {
  botId: string;
  trace: TraceSummary;
  block: number;
  onClose: () => void;
}

export function TraceDetail({ botId, trace, block, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [payload, setPayload] = useState<unknown>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    api<unknown>(`trace?${new URLSearchParams({ bot: botId, id: trace.id, at: trace.receivedAt })}`).then(setPayload, (failure) =>
      setError(failure.message),
    );
  }, [botId, trace]);

  const body = Array.isArray(payload) ? payload[0] : payload;
  const state = list(field(body, 'states'))[block];

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="detail-title">
      <header>
        <h2 id="detail-title">{block < 0 ? 'JSON do trace' : (trace.blocks[block]?.name ?? 'Bloco')}</h2>
        <button onClick={() => dialog.current?.close()}>Fechar</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!error && payload === undefined && <p>Carregando…</p>}
      {state !== undefined && (
        <section aria-label={`Ações de ${blockName(state)}`}>
          {actionsOf(state).map(({ phase, action }, index) => {
            const type = text(field(action, 'type'));
            const failed = text(field(action, 'error'));
            return (
              <details key={index} className={failed ? 'action error' : 'action'} open={Boolean(failed)}>
                <summary>
                  {PHASES[phase]} · {LABELS[type.toLowerCase()] ?? (type || 'Ação')} ·{' '}
                  {ms(millis(field(action, 'elapsedMilliseconds')))}
                  {failed && ' · erro'}
                </summary>
                <Raw value={action} />
              </details>
            );
          })}
          {actionsOf(state).length === 0 && <p>Nenhuma ação neste bloco.</p>}
          <details>
            <summary>JSON do bloco</summary>
            <Raw value={state} />
          </details>
        </section>
      )}
      {payload !== undefined && (
        <details open={block < 0}>
          <summary>JSON bruto do trace</summary>
          <Raw value={payload} />
        </details>
      )}
    </dialog>
  );
}
