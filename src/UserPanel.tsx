import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ContactView, ContextVariable, TraceSummary } from '../shared/types';
import { api } from './api';

interface Props {
    trace: TraceSummary;
    botName?: string;
    onClose: () => void;
}

const RESET = 'reset';

export function UserPanel({ trace, botName, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [view, setView] = useState<ContactView>();
    const [editing, setEditing] = useState<ContextVariable>();
    const [confirming, setConfirming] = useState('');
    const [isBusy, setIsBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [savedCount, setSavedCount] = useState(0);

    const send = useCallback(
        async (operation: string, data: object = {}) => {
            setIsBusy(true);
            setMessage('');
            const body = { ...data, bot: trace.botId, id: trace.id, at: trace.receivedAt, operation };
            try {
                setView(await api<ContactView>('contact', { method: 'POST', body }));
                setSavedCount((count) => count + 1);
                if (operation !== 'read') setMessage('Feito.');
                return true;
            } catch (failure) {
                setMessage((failure as Error).message);
                if (operation !== 'read') {
                    await api<ContactView>('contact', { method: 'POST', body: { ...body, operation: 'read' } }).then(
                        setView,
                        () => undefined,
                    );
                }
                return false;
            } finally {
                setIsBusy(false);
                setConfirming('');
            }
        },
        [trace],
    );

    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
        void send('read');
    }, [send]);

    async function saveVariable(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.currentTarget));
        if (await send('setVariable', { ...data, type: editing?.type })) setEditing(undefined);
    }

    async function saveContact(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const extras = Object.fromEntries(
            Object.keys(view?.contact?.extras ?? {}).map((key) => [key, String(form.get(`extra:${key}`) ?? '')]),
        );
        const newExtra = String(form.get('newExtra') ?? '').trim();
        if (newExtra) extras[newExtra] = String(form.get('newExtraValue') ?? '');
        const [name, email, phoneNumber] = ['name', 'email', 'phoneNumber'].map((key) => String(form.get(key) ?? ''));
        await send('saveContact', { name, email, phoneNumber, extras });
    }

    const warning = `de ${view?.identity} em ${view?.owner} (trace de ${botName ?? trace.botId}). Não dá para desfazer.`;

    return (
        <dialog ref={dialog} onClose={onClose} aria-labelledby="user-title">
            <header>
                <h2 id="user-title">Usuário {trace.user}</h2>
                <button onClick={() => dialog.current?.close()}>Fechar</button>
            </header>
            {message && <p role="status">{message}</p>}
            {!view && isBusy && <p>Carregando…</p>}
            {view && (
                <>
                    <p>Dados lidos com a chave de {view.owner}.</p>

                    <section aria-label="Variáveis de contexto">
                        <h3>Variáveis de contexto ({view.variables.length})</h3>
                        <ul className="bot-list">
                            {view.variables.map((variable) => (
                                <li key={variable.name}>
                                    <span className="variable">
                                        <strong>{variable.name}</strong> {variable.value}
                                    </span>
                                    {confirming === variable.name ? (
                                        <span role="group" aria-label="Confirmar exclusão">
                                            Apagar {variable.name} {warning}
                                            <button
                                                className="danger"
                                                disabled={isBusy}
                                                onClick={() => send('deleteVariable', { name: variable.name })}
                                            >
                                                Apagar
                                            </button>
                                            <button onClick={() => setConfirming('')}>Cancelar</button>
                                        </span>
                                    ) : (
                                        <span>
                                            <button onClick={() => setEditing(variable)}>Editar</button>
                                            <button className="danger" onClick={() => setConfirming(variable.name)}>Apagar</button>
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>

                        <form key={`${editing?.name ?? 'new'}:${savedCount}`} className="bot-form" onSubmit={saveVariable}>
                            <h4>{editing ? `Editar ${editing.name}` : 'Nova variável'}</h4>
                            <label>
                                Nome
                                <input name="name" defaultValue={editing?.name} readOnly={Boolean(editing)} required />
                            </label>
                            <label>
                                Valor
                                <textarea name="value" defaultValue={editing?.value} rows={3} />
                            </label>
                            <button type="submit" disabled={isBusy}>
                                Salvar variável
                            </button>
                            {editing && (
                                <button type="button" onClick={() => setEditing(undefined)}>
                                    Cancelar edição
                                </button>
                            )}
                        </form>

                        {confirming === RESET ? (
                            <span role="group" aria-label="Confirmar zerar contexto">
                                Apagar todas as variáveis {warning}
                                <button className="danger" disabled={isBusy} onClick={() => send('resetContext')}>
                                    Zerar
                                </button>
                                <button onClick={() => setConfirming('')}>Cancelar</button>
                            </span>
                        ) : (
                            <button disabled={isBusy || !view.variables.length} onClick={() => setConfirming(RESET)}>
                                Zerar contexto
                            </button>
                        )}
                    </section>

                    <form key={`contact:${savedCount}`} className="bot-form" onSubmit={saveContact}>
                        <h3>Contato</h3>
                        {!view.contact && <p>Sem contato salvo. Salvar cria um.</p>}
                        <label>
                            Nome
                            <input name="name" defaultValue={view.contact?.name} />
                        </label>
                        <label>
                            E-mail
                            <input name="email" defaultValue={view.contact?.email} />
                        </label>
                        <label>
                            Telefone
                            <input name="phoneNumber" defaultValue={view.contact?.phoneNumber} />
                        </label>
                        {Object.entries(view.contact?.extras ?? {}).map(([key, value]) => (
                            <label key={key}>
                                Extra: {key}
                                <input name={`extra:${key}`} defaultValue={value} />
                            </label>
                        ))}
                        <label>
                            Novo extra
                            <input name="newExtra" />
                        </label>
                        <label>
                            Valor do novo extra
                            <input name="newExtraValue" />
                        </label>
                        <p>Deixar nome, e-mail ou telefone em branco mantém o valor atual.</p>
                        <button type="submit" disabled={isBusy}>
                            Salvar contato
                        </button>
                    </form>
                </>
            )}
        </dialog>
    );
}
