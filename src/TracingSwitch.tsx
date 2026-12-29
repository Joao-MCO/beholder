import type { TracingState } from './activation';

interface Props {
    name: string;
    state: TracingState;
    isBusy: boolean;
    onEnable: () => void;
    onDisable: () => void;
}

export function TracingSwitch({ name, state, isBusy, onEnable, onDisable }: Props) {
    if (state === 'partial' || state === 'failed') {
        return (
            <span className="switch-actions">
                <button disabled={isBusy} onClick={onEnable}>
                    Ativar
                </button>
                <button disabled={isBusy} onClick={onDisable}>
                    Desativar
                </button>
            </span>
        );
    }
    return (
        <input
            type="checkbox"
            role="switch"
            aria-label={`Tracing de ${name}`}
            checked={state === 'on'}
            disabled={isBusy || state === 'loading'}
            onChange={() => (state === 'on' ? onDisable() : onEnable())}
        />
    );
}
