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
