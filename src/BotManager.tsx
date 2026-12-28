import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Bot, BotSuggestion } from '../shared/types';
import { api } from './api';

interface Props {
    bots: Bot[];
    onChange: () => Promise<unknown>;
    onClose: () => void;
}

export function BotManager({ bots, onChange, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [editing, setEditing] = useState<Bot>();
    const [removing, setRemoving] = useState('');
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState('');
    const [routerId, setRouterId] = useState('');
    const [suggestions, setSuggestions] = useState<BotSuggestion[]>([]);
    const [savedCount, setSavedCount] = useState(0);
    const routers = bots.filter((bot) => !bot.routerId && bot.botId !== editing?.botId);

    useEffect(() => {
        setSuggestions([]);
        if (!routerId) return;
        let isStale = false;
        api<BotSuggestion[]>(`bots?${new URLSearchParams({ suggest: routerId })}`).then(
            (found) => !isStale && setSuggestions(found),
            () => undefined,
        );
        return () => {
            isStale = true;
        };
    }, [routerId]);

    const unregistered = suggestions.filter((suggestion) => !bots.some((bot) => bot.botId === suggestion.botId));

    function edit(bot?: Bot) {
        setEditing(bot);
        setRouterId(bot?.routerId ?? '');
    }

    function fillName(input: HTMLInputElement) {
        const name = input.form?.elements.namedItem('name') as HTMLInputElement;
        const suggestion = suggestions.find((candidate) => candidate.botId === input.value);
        if (suggestion && !name.value) name.value = suggestion.name;
    }

    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
    }, []);

    async function run(action: () => Promise<unknown>) {
        setIsBusy(true);
        setError('');
        try {
            await action();
            await onChange();
            return true;
        } catch (failure) {
            setError((failure as Error).message);
            return false;
        } finally {
            setIsBusy(false);
        }
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        const isSaved = await run(() =>
            editing
                ? api(`bots?${new URLSearchParams({ bot: editing.botId })}`, { method: 'PUT', body })
                : api('bots', { method: 'POST', body }),
        );
        if (!isSaved) return;
        if (editing) edit(undefined);
        setSavedCount((count) => count + 1);
    }

    async function remove(botId: string) {
        await run(() => api(`bots?${new URLSearchParams({ bot: botId })}`, { method: 'DELETE' }));
        setRemoving('');
    }

    return (
        <dialog ref={dialog} onClose={onClose} aria-labelledby="bots-title">
            <header>
                <h2 id="bots-title">Bots cadastrados</h2>
                <button onClick={() => dialog.current?.close()}>Fechar</button>
            </header>

            <ul className="bot-list">
                {bots.map((bot) => (
                    <li key={bot.botId}>
                        <span>
                            <strong>{bot.name}</strong> {bot.botId}
                        </span>
                        {removing === bot.botId ? (
                            <span role="group" aria-label="Confirmar exclusão">
                                Apaga o cadastro e os traces.
                                <button disabled={isBusy} onClick={() => remove(bot.botId)}>
                                    Excluir
                                </button>
                                <button onClick={() => setRemoving('')}>Cancelar</button>
                            </span>
                        ) : (
                            <span>
                                <button onClick={() => edit(bot)}>Editar</button>
                                <button onClick={() => setRemoving(bot.botId)}>Excluir</button>
                            </span>
                        )}
                    </li>
                ))}
            </ul>

            <form key={`${editing?.botId ?? 'new'}:${savedCount}`} className="bot-form" onSubmit={save}>
                <h3>{editing ? `Editar ${editing.name}` : 'Novo bot'}</h3>
                <label>
                    Roteador, se for um sub-bot
                    <select name="routerId" value={routerId} onChange={(event) => setRouterId(event.target.value)}>
                        <option value="">Nenhum</option>
                        {routers.map((bot) => (
                            <option key={bot.botId} value={bot.botId}>
                                {bot.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Nome
                    <input name="name" defaultValue={editing?.name} required maxLength={100} />
                </label>
                <label>
                    Identificador do bot
                    <input
                        name="botId"
                        list="bot-suggestions"
                        defaultValue={editing?.botId}
                        readOnly={Boolean(editing)}
                        onChange={(event) => fillName(event.target)}
                        required
                    />
                    <datalist id="bot-suggestions">
                        {unregistered.map((suggestion) => (
                            <option key={suggestion.botId} value={suggestion.botId}>
                                {suggestion.name}
                            </option>
                        ))}
                    </datalist>
                </label>
                <label>
                    Tenant (contrato), se houver
                    <input name="tenant" defaultValue={editing?.tenant} pattern="[a-z0-9\-]*" />
                </label>
                <label>
                    Chave (header Authorization, começa com “Key ”)
                    <input
                        type="password"
                        name="authorizationKey"
                        autoComplete="off"
                        required={!editing}
                        placeholder={editing ? 'Em branco mantém a atual' : ''}
                    />
                </label>
                {error && <p role="alert">{error}</p>}
                <button type="submit" disabled={isBusy}>
                    {isBusy ? 'Conferindo no Blip…' : 'Salvar'}
                </button>
                {editing && (
                    <button type="button" onClick={() => edit(undefined)}>
                        Cancelar edição
                    </button>
                )}
            </form>
        </dialog>
    );
}
