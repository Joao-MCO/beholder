export const SESSION_EXPIRED_EVENT = 'session-expired';

export class ApiError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
    }
}

export async function api<T>(path: string, init?: { method: string; body?: unknown }): Promise<T> {
    const response = await fetch(`/api/${path}`, {
        method: init?.method,
        headers: init?.body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    if (!response.ok) throw new ApiError(response.status, data?.error ?? `Erro ${response.status}`);
    return data as T;
}
