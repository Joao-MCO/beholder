// O formato do trace foi inferido de clientes antigos do Beholder: toda leitura é tolerante.
export type Json = Record<string, unknown>;

export const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lê uma chave ignorando maiúsculas/minúsculas. */
export function field(source: unknown, name: string): unknown {
  if (!isObject(source)) return undefined;
  if (name in source) return source[name];
  const key = Object.keys(source).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : source[key];
}

export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function text(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v === undefined || v === null) return '';
  return JSON.stringify(v);
}

export const millis = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const hasError = (v: unknown): boolean => Boolean(field(v, 'error'));

export const hasWarning = (v: unknown): boolean => Boolean(field(v, 'warning'));

const ACTION_PHASES = ['inputActions', 'outputActions', 'afterStateChangedActions', 'localCustomActions'] as const;

export type ActionPhase = (typeof ACTION_PHASES)[number];

export function actionsOf(state: unknown) {
  return ACTION_PHASES.flatMap((phase) =>
    list(field(state, phase)).map((action) => ({ phase, action })),
  );
}

export const blockName = (state: unknown): string =>
  text(field(field(state, 'extensionData'), 'name')) || text(field(state, 'id')) || '(sem nome)';

export function inputLabel(input: string): string {
  if (!input.startsWith('{')) return input;
  const [origin, destination] = ['origin', 'destination'].map(
    (name) => new RegExp(`"${name}":"([^"]*)"`).exec(input)?.[1],
  );
  return origin && destination ? `Redirecionamento: ${origin} → ${destination}` : input;
}
