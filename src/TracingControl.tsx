import { useCallback, useEffect, useState } from 'react';
import type { TracingStatus, Usage } from '../shared/types';
import { api } from './api';

export function TracingControl({ botId, isRouter = false }: { botId: string; isRouter?: boolean }) {
  const [status, setStatus] = useState<TracingStatus>();
  const [usage, setUsage] = useState<Usage>();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const path = `tracing?${new URLSearchParams({ bot: botId })}`;

  const fail = useCallback((failure: unknown) => setMessage((failure as Error).message), []);

  useEffect(() => {
    api<TracingStatus>(path).then(setStatus, fail);
    api<Usage>('usage').then(setUsage, fail);
  }, [path, fail]);

  const isActive = Boolean(status?.working && status.published);
  const isPartial = Boolean(status && status.working !== status.published);

  async function apply(enabled: boolean) {
    setIsBusy(true);
    setIsConfirming(false);
    setMessage('');
    try {
      setStatus(await api<TracingStatus>(path, { method: 'POST', body: { enabled } }));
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
        <span>
          {isRouter ? 'Tracing no próprio roteador' : 'Tracing'} {isActive ? 'ativo' : isPartial ? 'parcial' : 'inativo'}
        </span>
      )}
      {status && !isConfirming && (
        <>
          {!isActive && !isRouter && (
            <button className="primary" disabled={isBusy} onClick={() => setIsConfirming(true)}>
              Ativar tracing
            </button>
          )}
          {(isActive || isPartial) && (
            <button disabled={isBusy} onClick={() => apply(false)}>
              Desativar
            </button>
          )}
        </>
      )}
      {isConfirming && (
        <span role="group" aria-label="Confirmar ativação">
          Isso altera a configuração working e published do bot.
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
