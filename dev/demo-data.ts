// Dados sintéticos: seguem o formato INFERIDO, ainda não validado contra um bot real.
export const DEMO_ENV = {
  APP_PASSWORD: 'demo-local',
  SESSION_SECRET: 'demo-session-secret',
  TRACE_INGEST_SECRET: 'demo-ingest',
  CREDENTIALS_ENCRYPTION_KEY: 'cd'.repeat(32),
  CRON_SECRET: 'demo-cron',
  PUBLIC_BASE_URL: 'http://localhost:5173',
  DATABASE_URL: '',
};

const action = (type: string, elapsedMilliseconds: number, error: string | null = null) => ({
  type,
  elapsedMilliseconds,
  error,
});

const tracking = (category: string, name: string) => ({
  ...action('TrackEvent', 12),
  parsedSettings: { category, action: name, extras: { origem: 'demonstração' } },
});

const state = (name: string, ms: number, inputActions: unknown[] = [], outputActions: unknown[] = []) => ({
  id: name.toLowerCase().replaceAll(' ', '-'),
  extensionData: { name },
  elapsedMilliseconds: ms,
  error: null,
  inputActions,
  outputActions,
  outputs: [],
});

export const demoTraces = [
  {
    user: 'usuario-exemplo@0mn.io',
    input: 'Oi',
    elapsedMilliseconds: 112,
    states: [
      state('Início', 4),
      state('Boas-vindas', 61, [action('SendMessage', 40)], [tracking('menu', 'boas-vindas enviada')]),
      state('Menu', 47, [action('ExecuteScriptV2', 9)]),
    ],
  },
  {
    user: 'cliente-teste@wa.gw.msging.net',
    input: 'Quero falar com um atendente',
    elapsedMilliseconds: 3290,
    states: [
      state('Menu', 18),
      state('Consulta horário', 3201, [], [action('ProcessHttp', 3180, 'Tempo limite excedido')]),
      state('Exceções', 71, [action('SendMessage', 66)]),
    ],
  },
  {
    user: 'usuario-aviso@0mn.io',
    input: 'Aviso de exemplo',
    elapsedMilliseconds: 90,
    warning: 'Resposta lenta no fluxo',
    outputActions: [action('ProcessHttp', 70)],
    states: [state('Menu', 20)],
  },
];

export const DEMO_BOT_KEY = 'Key ZGVtbzpkZW1v';

export const demoBots = [
  { botId: 'roteador-demo', name: 'Roteador de demonstração', routerId: '', traces: [] },
  { botId: 'bot-demo', name: 'Bot de demonstração', routerId: 'roteador-demo', traces: demoTraces },
  { botId: 'bot-vendas', name: 'Bot de vendas (demo)', routerId: 'roteador-demo', traces: demoTraces.slice(0, 1) },
];
