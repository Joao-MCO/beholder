import { afterEach, describe, expect, it, vi } from 'vitest';
import { blipConfig } from './blip';

const store = blipConfig({ botId: 'bot-teste', tenant: 'contrato', authorizationKey: 'Key dGVzdGU=' });

const answerWith = (body: unknown) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body)));

describe('blip configuration', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('trata configuração nunca salva como vazia', async () => {
        answerWith({ status: 'failure', reason: { code: 67 } });
        await expect(store.read('working')).resolves.toEqual({});
    });

    it('mantém a falha para qualquer outro código', async () => {
        answerWith({ status: 'failure', reason: { code: 34 } });
        await expect(store.read('working')).rejects.toThrow('código 34');
    });

    it('não ignora o código 67 ao gravar', async () => {
        answerWith({ status: 'failure', reason: { code: 67 } });
        await expect(store.write('working', {})).rejects.toThrow('código 67');
    });
});
