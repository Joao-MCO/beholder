import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ContactView, TraceSummary } from '../shared/types';
import { api } from './api';
import { displayValue, filterVariables, findVariable } from './variables';

interface Props {
    trace: TraceSummary;
    botName?: string;
    onClose: () => void;
}

const RESET = 'reset';

type Selection = { kind: 'contact' } | { kind: 'variable'; name: string } | { kind: 'new'; name: string };

const CONTACT: Selection = { kind: 'contact' };

export function UserPanel({ trace, botName, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [view, setView] = useState<ContactView>();
    const [selection, setSelection] = useState<Selection>(CONTACT);
    const [isEditing, setIsEditing] = useState(false);
    const [search, setSearch] = useState('');
    const [confirming, setConfirming] = useState('');
    const [isBusy, setIsBusy] = useState(false);
    const [message, setMessage] = useState('');

    const send = useCallback(
        async (operation: string, data: object = {}) => {
            setIsBusy(true);
            setMessage('');
            const body = { ...data, bot: trace.botId, id: trace.id, at: trace.receivedAt, operation };
            try {
                setView(await api<ContactView>('contact', { method: 'POST', body }));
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

    function select(next: Selection) {
        setSelection(next);
        setIsEditing(false);
        setConfirming('');
        setMessage('');
    }

    async function saveVariable(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.currentTarget));
        const type = selection.kind === 'variable' ? findVariable(view?.variables ?? [], selection.name)?.type : undefined;
        if (await send('setVariable', { ...data, type })) {
            setSelection({ kind: 'variable', name: String(data.name).trim() });
            setIsEditing(false);
            setSearch('');
        }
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
        if (await send('saveContact', { name, email, phoneNumber, extras })) setIsEditing(false);
    }

    function createVariable(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const name = search.trim();
        if (!name) return;
        const existing = view?.variables.find((variable) => variable.name.toLowerCase() === name.toLowerCase());
        select(existing ? { kind: 'variable', name: existing.name } : { kind: 'new', name });
    }

    async function deleteVariable(name: string) {
        if (await send('deleteVariable', { name })) setSelection(CONTACT);
    }

    async function resetContext() {
        if (await send('resetContext')) setSelection(CONTACT);
    }

    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setMessage('Copiado.');
        } catch {
            setMessage('Não foi possível copiar.');
        }
    }

    const warning = `de ${view?.identity} em ${view?.owner} (trace de ${botName ?? trace.botId}). Não dá para desfazer.`;
    const selected = selection.kind === 'variable' ? findVariable(view?.variables ?? [], selection.name) : undefined;
    const showsContact = selection.kind === 'contact' || (selection.kind === 'variable' && !selected);
    const isEditingContact = selection.kind === 'contact' && isEditing;
    const contactFields = view?.contact
        ? [
              ['Nome', view.contact.name],
              ['E-mail', view.contact.email],
              ['Telefone', view.contact.phoneNumber],
              ...Object.entries(view.contact.extras).map(([key, value]) => [`Extra: ${key}`, value]),
          ]
        : [];

    function variableForm(name: string, value: string, isNew: boolean) {
        return (
            <form className="bot-form" onSubmit={saveVariable}>
                <h3>{isNew ? 'Nova variável' : `Editar ${name}`}</h3>
                <label>
                    Nome
                    <input name="name" defaultValue={name} readOnly={!isNew} required />
                </label>
                <label>
                    Valor
                    <textarea name="value" defaultValue={value} rows={8} />
                </label>
                <button type="submit" disabled={isBusy}>
                    Salvar variável
                </button>
                <button type="button" onClick={() => (isNew ? select(CONTACT) : setIsEditing(false))}>
                    Cancelar
                </button>
            </form>
        );
    }

    return (
        <dialog ref={dialog} className="user-dialog" onClose={onClose} aria-labelledby="user-title">
            <header>
                <h2 id="user-title">Usuário {trace.user}</h2>
                <button onClick={() => dialog.current?.close()}>Fechar</button>
            </header>
            {message && <p role="status">{message}</p>}
            {!view && isBusy && <p>Carregando…</p>}
            {view && (
                <>
                    <p>Dados lidos com a chave de {view.owner}.</p>
                    <div className="user-columns">
                        <nav aria-label="Dados do usuário">
                            <button aria-current={showsContact} onClick={() => select(CONTACT)}>
                                Contato
                            </button>
                            <h3>Variáveis de contexto ({view.variables.length})</h3>
                            <ul>
                                {filterVariables(view.variables, search).map((variable) => (
                                    <li key={variable.name}>
                                        <button
                                            aria-current={selected?.name === variable.name}
                                            onClick={() => select({ kind: 'variable', name: variable.name })}
                                        >
                                            {variable.name}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <form className="user-search" onSubmit={createVariable}>
                                <input
                                    aria-label="Buscar ou criar variável"
                                    placeholder="Buscar ou criar variável"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                />
                                <button aria-label="Criar variável" disabled={!search.trim()}>
                                    +
                                </button>
                            </form>
                            {confirming === RESET ? (
                                <div className="confirmation" role="group" aria-label="Confirmar zerar contexto">
                                    <span>Apagar todas as variáveis {warning}</span>
                                    <button className="danger" disabled={isBusy} onClick={resetContext}>
                                        Zerar
                                    </button>
                                    <button onClick={() => setConfirming('')}>Cancelar</button>
                                </div>
                            ) : (
                                <button
                                    className="danger"
                                    disabled={isBusy || !view.variables.length}
                                    onClick={() => setConfirming(RESET)}
                                >
                                    Zerar contexto
                                </button>
                            )}
                        </nav>

                        <section key={JSON.stringify(selection)} className="user-detail">
                            {selection.kind === 'new' && variableForm(selection.name, '', true)}

                            {selected && isEditing && variableForm(selected.name, selected.value, false)}

                            {selected && !isEditing && (
                                <>
                                    <h3>{selected.name}</h3>
                                    <pre>{displayValue(selected.value)}</pre>
                                    {confirming === selected.name ? (
                                        <div className="confirmation" role="group" aria-label="Confirmar exclusão">
                                            <span>
                                                Apagar {selected.name} {warning}
                                            </span>
                                            <button
                                                className="danger"
                                                disabled={isBusy}
                                                onClick={() => deleteVariable(selected.name)}
                                            >
                                                Apagar
                                            </button>
                                            <button onClick={() => setConfirming('')}>Cancelar</button>
                                        </div>
                                    ) : (
                                        <div className="detail-actions">
                                            <button onClick={() => copy(selected.value)}>Copiar</button>
                                            <button onClick={() => setIsEditing(true)}>Editar</button>
                                            <button className="danger" onClick={() => setConfirming(selected.name)}>
                                                Apagar
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}

                            {showsContact && !isEditingContact && (
                                <>
                                    <h3>Contato</h3>
                                    {!view.contact && <p>Sem contato salvo. Salvar cria um.</p>}
                                    <dl>
                                        {contactFields.map(([label, value]) => (
                                            <div key={label}>
                                                <dt>{label}</dt>
                                                <dd>{value || '—'}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <div className="detail-actions">
                                        {view.contact && (
                                            <button onClick={() => copy(JSON.stringify(view.contact, null, 2))}>Copiar</button>
                                        )}
                                        <button onClick={() => setIsEditing(true)}>Editar</button>
                                    </div>
                                </>
                            )}

                            {isEditingContact && (
                        <form className="bot-form" onSubmit={saveContact}>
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
                            <button type="button" onClick={() => setIsEditing(false)}>
                                Cancelar
                            </button>
                        </form>
                            )}
                        </section>
                    </div>
                </>
            )}
        </dialog>
    );
}
