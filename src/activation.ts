import type { BulkTracingResult } from '../shared/types';

export type TracingState = 'loading' | 'on' | 'partial' | 'off' | 'failed';

type Results = Record<string, BulkTracingResult | undefined>;

export const STATE_LABELS: Record<TracingState, string> = {
    loading: 'consultando…',
    on: 'ativo',
    partial: 'parcial',
    off: 'inativo',
    failed: 'falhou',
};

export function tracingState(result: Omit<BulkTracingResult, 'botId'> | undefined): TracingState {
    if (!result) return 'loading';
    if (result.error) return 'failed';
    if (result.working && result.published) return 'on';
    return result.working || result.published ? 'partial' : 'off';
}

export function botsToEnable(botIds: string[], results: Results): string[] {
    return botIds.filter((botId) => !['on', 'loading'].includes(tracingState(results[botId])));
}

export function botsToDisable(botIds: string[], results: Results): string[] {
    return botIds.filter((botId) => !['off', 'loading'].includes(tracingState(results[botId])));
}

export function failMissing(botIds: string[], results: Results, error: string): Record<string, BulkTracingResult> {
    return Object.fromEntries(
        botIds.map((botId) => [botId, results[botId] ?? { botId, working: false, published: false, error }]),
    );
}

export function expiryLabel(result: Omit<BulkTracingResult, 'botId'> | undefined): string {
    const isTracing = result?.working || result?.published;
    if (!isTracing || !result?.expiresAt) return '';
    const moment = new Date(result.expiresAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
    return `desliga em ${moment}`;
}
