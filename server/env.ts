import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (value: string) => createHash('sha256').update(value).digest();

export const safeEqual = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Falha fechado: sem a variável, a rota não funciona. */
export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new HttpError(500, `Variável de ambiente ausente: ${name}`);
  return value;
}

export const traceTarget = () =>
  `${env('PUBLIC_BASE_URL').replace(/\/+$/, '')}/api/ingest/${env('TRACE_INGEST_SECRET')}`;
