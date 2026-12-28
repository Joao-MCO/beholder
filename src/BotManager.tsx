import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Bot } from '../shared/types';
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
        form.reset();
        setEditing(undefined);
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
                                <button onClick={() => setEditing(bot)}>Editar</button>
                                <button onClick={() => setRemoving(bot.botId)}>Excluir</button>
                            </span>
                        )}
                    </li>
                ))}
            </ul>

            <form key={editing?.botId ?? 'new'} className="bot-form" onSubmit={save}>
                <h3>{editing ? `Editar ${editing.name}` : 'Novo bot'}</h3>
                <label>
                    Nome
                    <input name="name" defaultValue={editing?.name} required maxLength={100} />
                </label>
                <label>
                    Identificador do bot
                    <input name="botId" defaultValue={editing?.botId} readOnly={Boolean(editing)} required />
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
                    <button type="button" onClick={() => setEditing(undefined)}>
                        Cancelar edição
                    </button>
                )}
            </form>
        </dialog>
    );
}
