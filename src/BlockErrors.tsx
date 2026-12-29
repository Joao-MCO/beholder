import { useEffect, useRef, useState } from 'react';
import type { BlockErrors as BlockErrorCount } from '../shared/types';
import { api } from './api';

interface Props {
    source: Record<string, string>;
    botName: (botId: string) => string | undefined;
    onSelect: (block: string) => void;
    onClose: () => void;
}

export function BlockErrors({ source, botName, onSelect, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [found, setFound] = useState<BlockErrorCount[]>();
    const [error, setError] = useState('');
    const query = new URLSearchParams(source).toString();

    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
        api<BlockErrorCount[]>(`block-errors?${query}`).then(setFound, (failure: Error) => setError(failure.message));
    }, [query]);

    const failing = found?.filter((item) => item.errors > 0) ?? [];

    function select(block: string) {
        onSelect(block);
        dialog.current?.close();
    }

    return (
        <dialog ref={dialog} onClose={onClose} aria-labelledby="block-errors-title">
            <header>
                <h2 id="block-errors-title">Erros por bloco</h2>
                <button onClick={() => dialog.current?.close()}>Fechar</button>
            </header>
            {error && <p role="alert">{error}</p>}
            {!error && !found && <p>Carregando…</p>}
            {found && failing.length === 0 && <p>Nenhum erro no período.</p>}
            <ul className="activation-list">
                {failing.map((item) => (
                    <li key={`${item.botId}:${item.block}`}>
                        <span className="activation-name">
                            {item.block}
                            <small>
                                {botName(item.botId)} {item.errors} erro(s) em {item.total} passagem(ns)
                            </small>
                        </span>
                        <button onClick={() => select(item.block)}>Ver traces</button>
                    </li>
                ))}
            </ul>
        </dialog>
    );
}
