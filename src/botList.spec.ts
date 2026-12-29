import { describe, expect, it } from 'vitest';
import { groupByRouter, topLevelBots } from './botList';

const bot = (botId: string, routerId: string | null) => ({ botId, name: botId, tenant: '', routerId, environment: null });
const bots = [bot('router', null), bot('sub', 'router'), bot('alone', null)];

describe('bot list', () => {
    it('shows routers and standalone bots, never the sub-bots', () => {
        expect(topLevelBots(bots).map((item) => item.botId)).toEqual(['router', 'alone']);
    });

    it('keeps every sub-bot reachable under its router', () => {
        const groups = groupByRouter(bots).map((group) => [group.bot.botId, group.subBots.map((item) => item.botId)]);
        expect(groups).toEqual([
            ['router', ['sub']],
            ['alone', []],
        ]);
    });
});
