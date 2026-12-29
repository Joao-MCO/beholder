import { useCallback, useEffect, useRef, useState } from 'react';
import type { Bot, BulkTracingResult } from '../shared/types';
import { botsToDisable, botsToEnable, expiryLabel, failMissing, STATE_LABELS, tracingState } from './activation';
import { api } from './api';
import { DurationSelect } from './DurationSelect';
import { TracingSwitch } from './TracingSwitch';

interface Props {
  routerId: string;
  subBots: Bot[];
}

interface Change {
  enabled: boolean;
  botIds: string[];
}

export function RouterTracing({ routerId, subBots }: Props) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [results, setResults] = useState<Record<string, BulkTracingResult>>({});
  const [pending, setPending] = useState<Change>();
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [hours, setHours] = useState(8);
  const path = `tracing?${new URLSearchParams({ router: routerId })}`;

  const merge = useCallback((found: BulkTracingResult[]) => {
    setResults((known) => ({ ...known, ...Object.fromEntries(found.map((result) => [result.botId, result])) }));
  }, []);

  const ids = subBots.map((bot) => bot.botId);
  const idList = ids.join();

  const refresh = useCallback(
    () =>
      api<BulkTracingResult[]>(path).then(merge, (failure: Error) => {
        setMessage(failure.message);
        setResults((known) => failMissing(idList.split(','), known, failure.message));
      }),
    [path, idList, merge],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function apply({ enabled, botIds }: Change) {
    setBusyIds(botIds);
    setPending(undefined);
    setMessage('');
    try {
      const found = await api<BulkTracingResult[]>(path, { method: 'POST', body: { enabled, hours, bots: botIds } });
      merge(found);
      const failures = found.filter((result) => result.error).length;
      setMessage(
        failures
          ? `${failures} de ${found.length} falharam.`
          : 'Feito. Já vale para as próximas mensagens.',
      );
    } catch (failure) {
      setResults({});
      await refresh();
      setMessage((failure as Error).message);
    } finally {
      setBusyIds([]);
    }
  }

  const states = ids.map((botId) => tracingState(results[botId]));
  const activeCount = states.filter((state) => state === 'on').length;
  const failedCount = states.filter((state) => state === 'failed').length;
  const summary = states.includes('loading')
    ? 'consultando…'
    : `${activeCount} de ${subBots.length}${failedCount ? ` (${failedCount} falharam)` : ''}`;
  const pendingTarget =
    pending?.botIds.length === 1
      ? subBots.find((bot) => bot.botId === pending.botIds[0])?.name
      : `${pending?.botIds.length} bots`;
  const isBusy = busyIds.length > 0;
  const enableIds = botsToEnable(ids, results);
  const disableIds = botsToDisable(ids, results);

  return (
    <div className="router">
      <span>
        Sub-bots com tracing: {summary}
      </span>
      <button className="primary" onClick={() => drawer.current?.showModal()}>
        Ativação
      </button>
      <dialog ref={drawer} className="drawer" aria-labelledby="activation-title" onClose={() => setPending(undefined)}>
        <header>
          <h2 id="activation-title">Lista de bots</h2>
          <button onClick={() => drawer.current?.close()}>Fechar</button>
        </header>
        <p>Selecione os bots que serão monitorados.</p>
        <div className="drawer-bar">
          <button disabled={isBusy || !disableIds.length} onClick={() => setPending({ enabled: false, botIds: disableIds })}>
            Desativar todos
          </button>
          <button disabled={isBusy || !enableIds.length} onClick={() => setPending({ enabled: true, botIds: enableIds })}>
            Ativar todos
          </button>
          {pending && (
            <div className="confirmation" role="group" aria-label="Confirmar alteração">
              <span>
                {pending.enabled
                  ? `Ativar altera a configuração de ${pendingTarget} e tira os traces da extensão oficial.`
                  : `Desativar o tracing de ${pendingTarget}?`}
              </span>
              {pending.enabled && <DurationSelect hours={hours} onChange={setHours} />}
              <button className="primary" onClick={() => apply(pending)}>
                Confirmar
              </button>
              <button onClick={() => setPending(undefined)}>Cancelar</button>
            </div>
          )}
          {message && <p role="status">{message}</p>}
        </div>
        <ul className="activation-list">
          {subBots.map((bot) => {
            const result = results[bot.botId];
            const state = busyIds.includes(bot.botId) ? 'loading' : tracingState(result);
            return (
              <li key={bot.botId}>
                <span className="activation-name">
                  {bot.name}
                  <small>
                    {STATE_LABELS[state]}
                    {state === 'failed' && `: ${result?.error}`}
                    {expiryLabel(result) && `, ${expiryLabel(result)}`}
                  </small>
                </span>
                <TracingSwitch
                  name={bot.name}
                  state={state}
                  isBusy={isBusy}
                  onEnable={() => setPending({ enabled: true, botIds: [bot.botId] })}
                  onDisable={() => apply({ enabled: false, botIds: [bot.botId] })}
                />
              </li>
            );
          })}
        </ul>
      </dialog>
    </div>
  );
}
