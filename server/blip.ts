import { randomUUID } from 'node:crypto';
import { isObject, type Json } from '../shared/trace.js';
import { env, HttpError } from './env.js';

export type Version = 'working' | 'published';

export interface ConfigStore {
  read(version: Version): Promise<Json>;
  write(version: Version, config: Json): Promise<void>;
}

async function command(body: Json): Promise<unknown> {
  const response = await fetch(env('BLIP_COMMANDS_URL'), {
    method: 'POST',
    headers: { Authorization: env('BLIP_AUTHORIZATION_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: randomUUID(), ...body }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new HttpError(502, `Blip respondeu HTTP ${response.status}`);
  const result = (await response.json()) as { status?: string; resource?: unknown; reason?: { code?: number } };
  if (result.status !== 'success') {
    throw new HttpError(502, `Comando recusado pelo Blip (código ${result.reason?.code ?? 'desconhecido'})`);
  }
  return result.resource;
}

const uri = (version: Version) => `/buckets/blip_portal:builder_${version}_configuration`;

export const blipConfig: ConfigStore = {
  async read(version) {
    const resource = await command({ method: 'get', uri: uri(version) });
    // Sem uma configuração legível não há o que mesclar: gravar apagaria as outras chaves.
    if (!isObject(resource)) throw new HttpError(502, `Configuração ${version} ilegível`);
    return resource;
  },
  async write(version, config) {
    await command({ method: 'set', uri: uri(version), type: 'application/json', resource: config });
  },
};
