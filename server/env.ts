import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const INGEST_PATH = '/api/ingest/';

const digest = (value: string) => createHash('sha256').update(value).digest();

export const safeEqual = (first: string, second: string) => timingSafeEqual(digest(first), digest(second));

export class HttpError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
    }
}

export function env(name: string): string {
    const value = process.env[name];
    if (!value) throw new HttpError(500, `Variável de ambiente ausente: ${name}`);
    return value;
}

export function ingestToken(botId: string): string {
    const signature = createHmac('sha256', env('TRACE_INGEST_SECRET')).update(botId).digest('hex');
    return `${botId}.${signature}`;
}

export function botIdFromToken(token: string): string | null {
    const botId = token.slice(0, token.lastIndexOf('.'));
    return botId && safeEqual(token, ingestToken(botId)) ? botId : null;
}

export const traceTarget = (botId: string) =>
    `${env('PUBLIC_BASE_URL').replace(/\/+$/, '')}${INGEST_PATH}${ingestToken(botId)}`;
