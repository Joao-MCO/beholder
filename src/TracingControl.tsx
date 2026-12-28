import { useCallback, useEffect, useState } from 'react';
import type { TracingStatus, Usage } from '../shared/types';
import { api } from './api';

export function TracingControl() {
  const [status, setStatus] = useState<TracingStatus>();
  const [usage, setUsage] = useState<Usage>();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const fail = useCallback((e: unknown) => setMessage((e as Error).message), []);

  useEffect(() => {
    api<TracingStatus>('tracing').then(setStatus, fail);
    api<Usage>('usage').then(setUsage, fail);
  }, [fail]);

  const active = status?.working && status.published;
  const partial = status && status.working !== status.published;

  async function apply(enabled: boolean) {
    setBusy(true);
    setConfirming(false);
    setMessage('');
    try {
      setStatus(await api<TracingStatus>('tracing', { method: 'POST', body: { enabled } }));
      setMessage('Feito. Republique o fluxo no Builder para valer.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tracing">
      {status && (
        <span>
          {status.botId}: tracing {active ? 'ativo' : partial ? 'parcial' : 'inativo'}
        </span>
      )}
      {status && !confirming && (
        <>
          {!active && (
            <button disabled={busy} onClick={() => setConfirming(true)}>
              Ativar tracing
            </button>
          )}
          {(active || partial) && (
            <button disabled={busy} onClick={() => apply(false)}>
              Desativar
            </button>
          )}
        </>
      )}
      {confirming && (
        <span role="group" aria-label="Confirmar ativação">
          Isso altera a configuração working e published do bot.
          <button onClick={() => apply(true)}>Confirmar</button>
          <button onClick={() => setConfirming(false)}>Cancelar</button>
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
