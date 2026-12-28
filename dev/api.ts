// Servidor das rotas /api no `vite dev`. Não vai para a Vercel.
import { mkdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';
import type { ConfigStore } from '../server/blip.js';
import type { Db } from '../server/db.js';
import type { Json } from '../shared/trace.js';
import { demoTraces, DEMO_ENV } from './demo-data.js';

const ROUTES = ['traces', 'trace', 'tracing', 'usage', 'cleanup'];

function demoStore(): ConfigStore {
  const configs: Record<string, Json> = { working: {}, published: {} };
  return {
    read: async (version) => ({ ...configs[version] }),
    write: async (version, config) => {
      configs[version] = config;
    },
  };
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 5_000_000) break;
    chunks.push(chunk);
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, String(value));
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers,
    body: hasBody ? Buffer.concat(chunks) : undefined,
  });
}

async function send(response: Response, res: ServerResponse) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function devApi(): Plugin {
  const demo = process.env.BEHOLDER_DEMO === '1';
  let database: Promise<Db> | undefined;
  const store = demoStore();
  let seeded = false;

  async function run(server: ViteDevServer, request: Request): Promise<Response> {
    const [, , name, extra] = new URL(request.url).pathname.split('/');
    const file = name === 'ingest' && extra ? 'ingest/[token]' : ROUTES.includes(name) && !extra ? name : null;
    if (!file) return Response.json({ error: 'Não encontrado' }, { status: 404 });

    const dbModule = await server.ssrLoadModule('/server/db.ts');
    if (!process.env.DATABASE_URL) {
      database ??= import('@electric-sql/pglite').then(async ({ PGlite }) => {
        if (!demo) mkdirSync('.pglite', { recursive: true });
        return (await PGlite.create(demo ? undefined : '.pglite/data')) as unknown as Db;
      });
      dbModule.setDb(await database);
    }
    if (demo && !seeded) {
      seeded = true;
      const { saveTrace } = await server.ssrLoadModule('/server/traces.ts');
      for (const body of demoTraces) await saveTrace(dbModule.getDb(), DEMO_ENV.BLIP_BOT_ID, JSON.stringify(body), body);
    }
    if (demo && file === 'tracing') {
      const { tracingHandler } = await server.ssrLoadModule('/server/handlers.ts');
      return tracingHandler(store)(request);
    }
    const module = await server.ssrLoadModule(`/api/${file}.ts`);
    return module.default.fetch(request);
  }

  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      // A demo nunca usa o .env: assim não alcança o bot nem o banco reais.
      if (demo) Object.assign(process.env, DEMO_ENV);
      else {
        for (const [key, value] of Object.entries(loadEnv(server.config.mode, process.cwd(), ''))) {
          if (value) process.env[key] ??= value;
        }
      }
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        toRequest(req)
          .then((request) => run(server, request))
          .then((response) => send(response, res))
          .catch((error) => {
            console.error(error);
            res.statusCode = 500;
            res.end();
          });
      });
    },
  };
}
