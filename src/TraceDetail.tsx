import { useEffect, useRef, useState } from 'react';
import { actionsOf, blockName, field, list, millis, text, type ActionPhase } from '../shared/trace';
import type { TraceSummary } from '../shared/types';
import { api } from './api';
import { exportableTrace } from './exportTrace';
import { ms } from './TraceCard';

const LABELS: Record<string, string> = {
  executescript: 'Script',
  executescriptv2: 'Script',
  trackevent: 'TrackEvent',
  processhttp: 'Requisição HTTP',
};

const PHASES: Record<ActionPhase, string> = {
  inputActions: 'Entrada',
  outputActions: 'Saída',
  afterStateChangedActions: 'Após mudar de bloco',
  localCustomActions: 'Ação local',
};

const Raw = ({ value }: { value: unknown }) => <pre>{JSON.stringify(value, null, 2)}</pre>;

function Actions({ source }: { source: unknown }) {
  return actionsOf(source).map(({ phase, action }, index) => {
    const type = text(field(action, 'type'));
    const failure = text(field(action, 'error'));
    const warning = text(field(action, 'warning'));
    return (
      <details key={index} className={failure ? 'action error' : 'action'} open={Boolean(failure || warning)}>
        <summary>
          {PHASES[phase]} · {LABELS[type.toLowerCase()] ?? (type || 'Ação')} ·{' '}
          {ms(millis(field(action, 'elapsedMilliseconds')))}
          {failure && ' · erro'}
          {warning && ' · aviso'}
        </summary>
        <Raw value={action} />
      </details>
    );
  });
}

interface Props {
  trace: TraceSummary;
  block: number;
  onClose: () => void;
}

export function TraceDetail({ trace, block, onClose }: Props) {
  const { botId } = trace;
  const dialog = useRef<HTMLDialogElement>(null);
  const [payload, setPayload] = useState<unknown>();
  const [error, setError] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    api<unknown>(`trace?${new URLSearchParams({ bot: botId, id: trace.id, at: trace.receivedAt })}`).then(setPayload, (failure) =>
      setError(failure.message),
    );
  }, [botId, trace]);

  const body = Array.isArray(payload) ? payload[0] : payload;
  const state = list(field(body, 'states'))[block];

  function download() {
    const file = new Blob([exportableTrace(payload, trace.user)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: url, download: `trace-${trace.id}.json` }).click();
    URL.revokeObjectURL(url);
    setIsExporting(false);
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="detail-title">
      <header>
        <h2 id="detail-title">{block < 0 ? 'JSON do trace' : (trace.blocks[block]?.name ?? 'Bloco')}</h2>
        <button disabled={payload === undefined} onClick={() => setIsExporting(true)}>
          Exportar
        </button>
        <button onClick={() => dialog.current?.close()}>Fechar</button>
      </header>
      {isExporting && (
        <div className="confirmation" role="group" aria-label="Confirmar exportação">
          <span>Só a identidade do usuário é mascarada. Mensagens e variáveis podem ter dados pessoais.</span>
          <button className="primary" onClick={download}>
            Baixar
          </button>
          <button onClick={() => setIsExporting(false)}>Cancelar</button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {!error && payload === undefined && <p>Carregando…</p>}
      {text(field(state ?? body, 'warning')) && <p className="warning">Aviso: {text(field(state ?? body, 'warning'))}</p>}
      {block < 0 && actionsOf(body).length > 0 && (
        <section aria-label="Ações do trace">
          <Actions source={body} />
        </section>
      )}
      {state !== undefined && (
        <section aria-label={`Ações de ${blockName(state)}`}>
          <Actions source={state} />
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
