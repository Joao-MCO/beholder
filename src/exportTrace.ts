const REMOVED = '[removido]';
const SECRET_FIELD = /^(tracetarget|authorization)$/i;
const MINIMUM_LOCAL_PART = 4;

const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function identityMask(user: string): (value: string) => string {
    const identity = user.split('/')[0];
    if (!identity) return (value) => value;
    const [localPart, channel] = identity.split('@');
    const masked = channel ? `usuario@${channel}` : 'usuario';
    const replacements: [string, string][] = [
        [identity, masked],
        [encodeURIComponent(identity), masked],
    ];
    if (localPart.length >= MINIMUM_LOCAL_PART) replacements.push([localPart, 'usuario']);
    const pattern = new RegExp(replacements.map(([original]) => escapePattern(original)).join('|'), 'gi');
    const replacementFor = new Map(replacements.map(([original, mask]) => [original.toLowerCase(), mask]));
    return (value) => value.replace(pattern, (found) => replacementFor.get(found.toLowerCase()) ?? masked);
}

const withoutSecrets = (value: string) =>
    value
        .replace(/https?:\/\/[^\s"'\\]*\/api\/ingest\/[^\s"'\\]*/gi, REMOVED)
        .replace(/((?:TraceTarget|Authorization)\\*"\s*:\s*\\*")[^"\\]*/gi, `$1${REMOVED}`)
        .replace(/\bKey [A-Za-z0-9+/=_-]{8,}/g, `Key ${REMOVED}`);

export function exportableTrace(payload: unknown, user: string): string {
    const maskIdentity = identityMask(user);
    const clean = (value: unknown): unknown => {
        if (typeof value === 'string') return maskIdentity(withoutSecrets(value));
        if (Array.isArray(value)) return value.map(clean);
        if (typeof value !== 'object' || value === null) return value;
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [maskIdentity(key), SECRET_FIELD.test(key) ? REMOVED : clean(item)]),
        );
    };
    return JSON.stringify(clean(payload), null, 2);
}
