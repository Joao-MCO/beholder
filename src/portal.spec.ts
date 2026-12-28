import { describe, expect, it } from 'vitest';
import { isPortalOrigin, summarizeApplication } from './portal';

describe('portal', () => {
    it.each(['https://portal.blip.ai', 'https://sharkdev.blip.ai'])('aceita a origem %s', (origin) => {
        expect(isPortalOrigin(origin)).toBe(true);
    });

    it.each(['http://portal.blip.ai', 'https://blip.ai.evil.com', 'https://evilblip.ai', 'null'])(
        'recusa a origem %s',
        (origin) => {
            expect(isPortalOrigin(origin)).toBe(false);
        },
    );

    it('informa que há chave sem nunca repetir o valor', () => {
        const summary = summarizeApplication({
            shortName: 'roteador',
            template: 'master',
            accessKey: 'valor-secreto',
            applicationJson: JSON.stringify({
                settings: { children: [{ identity: 'filho@msging.net', accessKey: 'outro-secreto' }] },
            }),
        });
        expect(summary).toEqual({
            shortName: 'roteador',
            template: 'master',
            hasAccessKey: true,
            children: ['filho@msging.net'],
        });
        expect(JSON.stringify(summary)).not.toContain('secreto');
    });

    it('tolera uma resposta inesperada', () => {
        expect(summarizeApplication(null)).toEqual({ shortName: '', template: '', hasAccessKey: false, children: [] });
    });
});
