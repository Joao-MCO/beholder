import { useCallback, useEffect, useState } from 'react';
import type { Bot, BulkTracingResult } from '../shared/types';
import { api } from './api';

interface Props {
  routerId: string;
  subBots: Bot[];
}

function describe(result: BulkTracingResult | undefined) {
  if (!result) return 'consultando…';
  if (result.error) return `falhou: ${result.error}`;
  if (result.working && result.published) return 'ativo';
  return result.working || result.published ? 'parcial' : 'inativo';
}

export function RouterTracing({ routerId, subBots }: Props) {
  const [results, setResults] = useState<Record<string, BulkTracingResult>>({});
  const [chosen, setChosen] = useState<string[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const path = `tracing?${new URLSearchParams({ router: routerId })}`;

  const merge = useCallback((found: BulkTracingResult[]) => {
    setResults((known) => ({ ...known, ...Object.fromEntries(found.map((result) => [result.botId, result])) }));
  }, []);

  const fail = useCallback((failure: unknown) => setMessage((failure as Error).message), []);

  useEffect(() => {
    api<BulkTracingResult[]>(path).then(merge, fail);
  }, [path, merge, fail]);

  const toggle = (botId: string) => {
    setChosen((current) => (current.includes(botId) ? current.filter((id) => id !== botId) : [...current, botId]));
  };

  async function apply(enabled: boolean) {
    setIsBusy(true);
    setIsConfirming(false);
    setMessage('');
    try {
      const found = await api<BulkTracingResult[]>(path, { method: 'POST', body: { enabled, bots: chosen } });
      merge(found);
      const failures = found.filter((result) => result.error).length;
      setMessage(
        failures
          ? `${failures} de ${found.length} falharam.`
          : 'Feito. Já vale para as próximas mensagens.',
      );
    } catch (failure) {
      fail(failure);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <details className="router">
      <summary>Sub-bots ({subBots.length})</summary>
      <ul>
        {subBots.map((bot) => (
          <li key={bot.botId}>
            <label>
              <input type="checkbox" checked={chosen.includes(bot.botId)} onChange={() => toggle(bot.botId)} /> {bot.name}
            </label>
            <span>Tracing {describe(results[bot.botId])}</span>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button onClick={() => setChosen(subBots.map((bot) => bot.botId))}>Marcar todos</button>
        {isConfirming ? (
          <span role="group" aria-label="Confirmar ativação">
            Isso altera a configuração de {chosen.length} bot(s) e tira os traces da extensão oficial.
            <button className="primary" onClick={() => apply(true)}>Confirmar</button>
            <button onClick={() => setIsConfirming(false)}>Cancelar</button>
          </span>
        ) : (
          <>
            <button className="primary" disabled={isBusy || !chosen.length} onClick={() => setIsConfirming(true)}>
              Ativar marcados
            </button>
            <button disabled={isBusy || !chosen.length} onClick={() => apply(false)}>
              Desativar marcados
            </button>
          </>
        )}
        {message && <span role="status">{message}</span>}
      </div>
    </details>
  );
}
