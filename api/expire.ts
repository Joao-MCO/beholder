import { expireHandler } from '../server/handlers.js';
import { blipConfig } from '../server/blip.js';

export default { fetch: expireHandler(blipConfig) };
