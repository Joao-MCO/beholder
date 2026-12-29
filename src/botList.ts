import type { Bot } from '../shared/types';

export const topLevelBots = (bots: Bot[]) => bots.filter((bot) => !bot.routerId);

export const groupByRouter = (bots: Bot[]) =>
  topLevelBots(bots).map((bot) => ({ bot, subBots: bots.filter((candidate) => candidate.routerId === bot.botId) }));
