import type { Bot } from '../shared/types';

export const topLevelBots = (bots: Bot[]) => bots.filter((bot) => !bot.routerId);
