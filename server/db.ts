import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';
import { env } from './env.js';

export interface Db {
    query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

let db: Db | undefined;

export function setDb(value: Db) {
    db = value;
}

export function getDb(): Db {
    if (!db) {
        const pool = new pg.Pool({ connectionString: env('DATABASE_URL'), max: 5 });
        pool.on('error', (error) => console.error('Conexão ociosa do banco encerrada:', error.name));
        attachDatabasePool(pool);
        db = pool as unknown as Db;
    }
    return db;
}
