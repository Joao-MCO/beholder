import { describe, expect, it } from 'vitest';
import { summarize } from '../server/traces';
import { actionsOf, inputLabel } from './trace';

const state = {
    inputActions: [{ type: 'a' }],
    outputActions: [{ type: 'b' }],
    afterStateChangedActions: [{ type: 'c', error: 'falhou' }],
    localCustomActions: [{ type: 'd', warning: 'devagar' }],
};

describe('trace actions', () => {
    it('lists the four action phases in execution order', () => {
        expect(actionsOf(state).map(({ phase }) => phase)).toEqual([
            'inputActions',
            'outputActions',
            'afterStateChangedActions',
            'localCustomActions',
        ]);
    });

    it('flags errors and warnings from the extra phases', () => {
        expect(summarize({ states: [state] }).blocks[0]).toMatchObject({ error: true, warning: true });
    });
});

describe('input label', () => {
    it('names a redirection between sub-bots, even when the text was cut', () => {
        expect(inputLabel('{"origin":"Main","destination":"Form","originBotIdentifier":"prin')).toBe(
            'Redirecionamento: Main → Form',
        );
    });

    it('keeps any other message as it is', () => {
        expect(inputLabel('Oi')).toBe('Oi');
        expect(inputLabel('{"pedido":1}')).toBe('{"pedido":1}');
        expect(inputLabel('meu "origin":"a" "destination":"b"')).toBe('meu "origin":"a" "destination":"b"');
    });
});

const trackEvent = (parsedSettings: unknown) => ({ type: 'TrackEvent', parsedSettings });

describe('trackings', () => {
    it('keeps category, action and extras of each block and of the trace', () => {
        const event = trackEvent({ category: 'menu', action: 'aberto', extras: { canal: 'whatsapp' } });
        const summary = summarize({ outputActions: [event], states: [{ outputActions: [event] }, {}] });
        const expected = { category: 'menu', action: 'aberto', extras: { canal: 'whatsapp' } };
        expect(summary.trackings).toEqual([expected]);
        expect(summary.blocks.map((block) => block.trackings)).toEqual([[expected], []]);
    });

    it('limits how much it stores and ignores what is not a tracking', () => {
        const extras = Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`k${index}`, 'x'.repeat(300)]));
        const events = Array.from({ length: 30 }, () => trackEvent({ category: 'c'.repeat(300), action: 1, extras }));
        const [block] = summarize({ states: [{ inputActions: [{ type: 'SendMessage' }, trackEvent(null), ...events] }] }).blocks;
        expect(block.trackings).toHaveLength(20);
        expect(block.trackings![0].category).toHaveLength(200);
        expect(Object.keys(block.trackings![0].extras)).toHaveLength(20);
        expect(block.trackings![0].extras.k0).toHaveLength(200);
    });
});
