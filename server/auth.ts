import { createHmac } from 'node:crypto';
import type { Db } from './db.js';
import { env, HttpError, safeEqual } from './env.js';
import { ensureSchema } from './schema.js';

const SESSION_HOURS = 8;
const MAX_FAILURES = 5;

const sign = (expiresAt: string) =>
    createHmac('sha256', env('SESSION_SECRET')).update(`${expiresAt}.${env('APP_PASSWORD')}`).digest('hex');

const sessionCookie = (value: string, maxAgeSeconds: number) =>
    `session=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}`;

export const logoutCookie = () => sessionCookie('', 0);

export async function login(db: Db, address: string, password: string): Promise<string> {
    await ensureSchema(db);
    const { rows } = await db.query<{ total: string }>(
        `SELECT count(*) AS total FROM login_failures WHERE ip = $1 AND at > now() - interval '15 minutes'`,
        [address],
    );
    if (Number(rows[0].total) >= MAX_FAILURES) throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos.');
    if (!safeEqual(password, env('APP_PASSWORD'))) {
        await db.query('INSERT INTO login_failures (ip) VALUES ($1)', [address]);
        throw new HttpError(401, 'Senha incorreta');
    }
    const expiresAt = String(Date.now() + SESSION_HOURS * 3_600_000);
    return sessionCookie(`${expiresAt}.${sign(expiresAt)}`, SESSION_HOURS * 3600);
}

export function requireSession(request: Request) {
    const value = /(?:^|;\s*)session=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1] ?? '';
    const [expiresAt, signature] = value.split('.');
    const isValid = Boolean(signature) && Number(expiresAt) >= Date.now() && safeEqual(signature, sign(expiresAt));
    if (!isValid) throw new HttpError(401, 'Sessão expirada');
}
