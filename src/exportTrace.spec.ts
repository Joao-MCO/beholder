import { describe, expect, it } from 'vitest';
import { exportableTrace } from './exportTrace';

const user = '5511999998888@wa.gw.msging.net';

describe('exported trace', () => {
    it('replaces the identity everywhere, including inside texts and keys', () => {
        const trace = {
            user,
            input: 'meu número é 5511999998888',
            [`contact:${user}`]: `{"identity":"${user}","url":"/c/${encodeURIComponent(user)}"}`,
        };

        const exported = exportableTrace(trace, `${user}/instancia`);

        expect(exported).not.toContain('5511999998888');
        expect(JSON.parse(exported)).toMatchObject({
            user: 'usuario@wa.gw.msging.net',
            input: 'meu número é usuario',
        });
    });

    it('removes credentials written inside JSON texts, however deeply', () => {
        const headers = '{"headers":{"Authorization":"Bearer abc123"}}';
        const exported = exportableTrace({ settings: headers, nested: JSON.stringify({ settings: headers }) }, '');

        expect(exported).not.toContain('abc123');
    });

    it('carries no key, ingestion URL or trace destination', () => {
        const trace = {
            TraceTarget: 'https://oficial.test/trace',
            headers: { Authorization: 'Key c2VncmVkbzpzZW5oYQ==' },
            text: 'POST https://app.test/api/ingest/bot.hmac com Key c2VncmVkbzpzZW5oYQ==',
            settings: '{"TraceTarget":"https://oficial.test/trace"}',
        };

        const exported = exportableTrace(trace, '');

        expect(exported).not.toContain('oficial.test');
        expect(exported).not.toContain('/api/ingest/');
        expect(exported).not.toContain('c2VncmVkbz');
    });
});
