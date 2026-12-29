import { describe, expect, it } from 'vitest';
import { topLevelBots } from './botList';

const bot = (botId: string, routerId: string | null) => ({ botId, name: botId, tenant: '', routerId });

describe('bot list', () => {
    it('shows routers and standalone bots, never the sub-bots', () => {
        const listed = topLevelBots([bot('router', null), bot('sub', 'router'), bot('alone', null)]);
        expect(listed.map((item) => item.botId)).toEqual(['router', 'alone']);
    });
});
