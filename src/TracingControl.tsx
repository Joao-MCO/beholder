import { useCallback, useEffect, useState } from 'react';
import type { TracingStatus, Usage } from '../shared/types';
import { expiryLabel, STATE_LABELS, tracingState } from './activation';
import { api } from './api';
import { DurationSelect } from './DurationSelect';
import { TracingSwitch } from './TracingSwitch';

export function TracingControl({ botId, isRouter = false }: { botId: string; isRouter?: boolean }) {
  const [status, setStatus] = useState<TracingStatus>();
  const [usage, setUsage] = useState<Usage>();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [hours, setHours] = useState(8);
  const [message, setMessage] = useState('');
  const path = `tracing?${new URLSearchParams({ bot: botId })}`;

  const fail = useCallback((failure: unknown) => setMessage((failure as Error).message), []);

  useEffect(() => {
    api<TracingStatus>(path).then(setStatus, fail);
    api<Usage>('usage').then(setUsage, fail);
  }, [path, fail]);

  const state = isBusy ? 'loading' : tracingState(status);
  const isActive = Boolean(status?.working && status.published);
  const isPartial = Boolean(status && status.working !== status.published);

  async function apply(enabled: boolean) {
    setIsBusy(true);
    setIsConfirming(false);
    setMessage('');
    try {
      setStatus(await api<TracingStatus>(path, { method: 'POST', body: { enabled, hours } }));
      setMessage('Feito. Já vale para as próximas mensagens.');
    } catch (failure) {
      fail(failure);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="tracing">
      {status && (!isRouter || isActive || isPartial) && (
        <span className="tracing-state">
          {isRouter ? 'Tracing no próprio roteador' : 'Tracing'} {STATE_LABELS[state]}
          {expiryLabel(status) && <small>{expiryLabel(status)}</small>}
          {isRouter ? (
            <button disabled={isBusy} onClick={() => apply(false)}>
              Desativar
            </button>
          ) : (
            <TracingSwitch
              name="bot"
              state={state}
              isBusy={isBusy || isConfirming}
              onEnable={() => setIsConfirming(true)}
              onDisable={() => apply(false)}
            />
          )}
        </span>
      )}
      {isConfirming && (
        <span role="group" aria-label="Confirmar ativação">
          Isso altera a configuração working e published do bot.
          <DurationSelect hours={hours} onChange={setHours} />
          <button className="primary" onClick={() => apply(true)}>Confirmar</button>
          <button onClick={() => setIsConfirming(false)}>Cancelar</button>
        </span>
      )}
      {usage && (
        <span>
          Banco: {usage.usedMb} de {usage.limitMb} MB
        </span>
      )}
      {message && <span role="status">{message}</span>}
    </div>
  );
}
