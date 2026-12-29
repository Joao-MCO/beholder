import { useEffect, useRef, useState } from 'react';
import { inputLabel } from '../shared/trace';
import type { TracePage, TraceSummary } from '../shared/types';
import { api } from './api';
import { loadTimeline } from './timeline';

interface Props {
    user: string;
    source: Record<string, string>;
    botName: (botId: string) => string | undefined;
    onClose: () => void;
}

export function ConversationTimeline({ user, source, botName, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [traces, setTraces] = useState<TraceSummary[]>();
    const [isTruncated, setIsTruncated] = useState(false);
    const [error, setError] = useState('');
    const query = new URLSearchParams(source).toString();

    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
        loadTimeline((path) => api<TracePage>(path), Object.fromEntries(new URLSearchParams(query)), user).then(
            (timeline) => {
                setTraces(timeline.traces);
                setIsTruncated(timeline.isTruncated);
            },
            (failure: Error) => setError(failure.message),
        );
    }, [query, user]);

    return (
        <dialog ref={dialog} onClose={onClose} aria-labelledby="timeline-title">
            <header>
                <h2 id="timeline-title">Linha do tempo</h2>
                <button onClick={() => dialog.current?.close()}>Fechar</button>
            </header>
            <p>{user}</p>
            {error && <p role="alert">{error}</p>}
            {!error && !traces && <p>Carregando…</p>}
            {isTruncated && <p>Mostrando só os traces mais recentes.</p>}
            <ol className="timeline">
                {traces?.map((trace) => (
                    <li key={trace.id} className={trace.error ? 'error' : undefined}>
                        <small>
                            <time dateTime={trace.receivedAt}>{new Date(trace.receivedAt).toLocaleString('pt-BR')}</time>
                            {botName(trace.botId) && ` · ${botName(trace.botId)}`}
                            {trace.error && ' · erro'}
                        </small>
                        <strong>{inputLabel(trace.input) || '(sem texto)'}</strong>
                        <span>{trace.blocks.map((block) => block.name).join(' → ')}</span>
                    </li>
                ))}
            </ol>
        </dialog>
    );
}
