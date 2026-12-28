// Dados sintéticos: seguem o formato INFERIDO, ainda não validado contra um bot real.
export const DEMO_ENV = {
  TRACE_INGEST_SECRET: 'demo-ingest',
  CRON_SECRET: 'demo-cron',
  BLIP_BOT_ID: 'bot-demo',
  PUBLIC_BASE_URL: 'http://localhost:5173',
  DATABASE_URL: '',
};

const action = (type: string, elapsedMilliseconds: number, error: string | null = null) => ({
  type,
  elapsedMilliseconds,
  error,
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
      state('Boas-vindas', 61, [action('SendMessage', 40)], [action('TrackEvent', 12)]),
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
];
