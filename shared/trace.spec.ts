import { describe, expect, it } from 'vitest';
import { summarize } from '../server/traces';
import { actionsOf } from './trace';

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
