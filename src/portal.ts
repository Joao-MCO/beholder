import { field, list, text } from '../shared/trace';

const PORTAL_ORIGIN = /^https:\/\/([a-z0-9-]+\.)?blip\.ai$/;
const REPLY_TIMEOUT_MS = 10_000;

export const isPortalOrigin = (origin: string) => PORTAL_ORIGIN.test(origin);

function parsed(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    try {
        return JSON.parse(value);
    } catch {
        return undefined;
    }
}

export function summarizeApplication(application: unknown) {
    const settings = field(parsed(field(application, 'applicationJson')), 'settings');
    return {
        shortName: text(field(application, 'shortName')),
        template: text(field(application, 'template')),
        hasAccessKey: Boolean(field(application, 'accessKey')),
        children: list(field(settings, 'children'))
            .map((child) => text(field(child, 'identity')))
            .filter(Boolean),
    };
}

export function getApplication(identity: string | null): Promise<unknown> {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => finish(() => reject(new Error('O portal não respondeu'))), REPLY_TIMEOUT_MS);

        function finish(settle: () => void) {
            window.clearTimeout(timer);
            window.removeEventListener('message', receive);
            settle();
        }

        function receive(event: MessageEvent) {
            const isFromPortal = event.source === window.parent && isPortalOrigin(event.origin);
            if (!isFromPortal || event.data?.trackingProperties?.id !== id) return;
            const { error, response } = event.data;
            finish(() => (error ? reject(new Error('O portal recusou o pedido')) : resolve(response)));
        }

        window.addEventListener('message', receive);
        window.parent.postMessage(
            {
                message: { action: 'blipEvent:getApplication', content: identity, caller: window.name },
                trackingProperties: { id },
            },
            '*',
        );
    });
}
