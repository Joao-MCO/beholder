import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env, HttpError } from './env.js';

const ALGORITHM = 'aes-256-gcm';

function encryptionKey() {
    const key = Buffer.from(env('CREDENTIALS_ENCRYPTION_KEY'), 'hex');
    if (key.length !== 32) throw new HttpError(500, 'CREDENTIALS_ENCRYPTION_KEY precisa ter 64 caracteres hexadecimais');
    return key;
}

export function encryptSecret(plainText: string, owner: string): string {
    const initializationVector = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, encryptionKey(), initializationVector);
    cipher.setAAD(Buffer.from(owner));
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    return [initializationVector, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join('.');
}

export function decryptSecret(sealed: string, owner: string): string {
    const [initializationVector, authTag, encrypted] = sealed.split('.').map((part) => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv(ALGORITHM, encryptionKey(), initializationVector, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(owner));
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
