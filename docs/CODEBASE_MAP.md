---
last_mapped: 2026-12-29T13:23:04Z
total_files: 75
total_tokens: 79456
---

# Mapa do código

> Gerado pelo Cartographer em 29/12/2026, a partir de leitura do código. Nada foi executado para produzi-lo.

## Visão geral

O Beholder recebe os traces do Builder da Blip, guarda por 7 dias e mostra em uma tela. O tracing é ligado gravando quatro variáveis `Trace*` no bot. Uma extensão do Chrome lista os sub-bots de um roteador no portal da Blip e os cadastra sem que ninguém digite chaves.

```mermaid
graph TB
    subgraph Navegador
        UI[App React - src/]
        Panel[panel.js + lib.js<br/>página do portal]
        Bridge[bridge.js]
        Worker[background.js + app.js]
    end
    subgraph Vercel
        API[api/*.ts]
        Handlers[server/handlers.ts]
    end
    DB[(Postgres)]
    Blip[Blip /commands]
    Portal[Portal Blip - WebSocket]
    Bot[Bot em execução]

    UI --> API
    Panel -->|postMessage| Bridge -->|runtime.sendMessage| Worker --> API
    Panel -->|LIME| Portal
    API --> Handlers --> DB
    Handlers -->|lê e grava configuração| Blip
    Bot -->|POST /api/ingest| API
```

## Estrutura

```
api/          invólucros de 3 linhas das Vercel Functions
server/       toda a lógica HTTP, Blip, tracing e banco
shared/       leitura tolerante do trace e DTOs usados pelos dois lados
src/          app React (Vite), sem roteador nem store externo
extension/    extensão do Chrome (Manifest V3), JavaScript sem build
dev/          rotas /api no vite dev e dados de demonstração
tests/        testes de ponta a ponta do servidor
scripts/      demo.mjs
docs/specs/   001 cadastro de bots, 002 roteadores, 003 confirmação na extensão, 004 Tracking Mode, 005 contato e contexto, 006 identidade visual, 007 ativação e variáveis; 008 segurança da ativação pela extensão, 009 desligamento automático, 010 análise dos traces (falta a linha do tempo), 011 exportar trace, 012 fim do backup do Application
```

## Módulos

### Servidor (`server/`)

| Arquivo | Papel | Exportações principais |
|---|---|---|
| `handlers.ts` | Toda a camada HTTP | `ingest`, `session`, `botsHandler`, `traces`, `trace`, `tracingHandler`, `usage`, `cleanupHandler` |
| `auth.ts` | Login por senha, sessão HMAC sem estado | `login`, `requireSession`, `logoutCookie` |
| `blip.ts` | Cliente de `/commands` | `blipConfig`, `ConfigStore`, `RunningConfiguration` |
| `expiry.ts` | Prazo do tracing e desligamento dos vencidos | `scheduleExpiry`, `expireTracing`, `validHours` |
| `bots.ts` | Cadastro de bots | `createBot`, `updateBot`, `deleteBot`, `listBots`, `findBot`, `subBotIds` |
| `tracing.ts` | Ligar, desligar e consultar tracing | `enableTracing`, `disableTracing`, `tracingStatus`, `forEachBot` (lotes de 5) |
| `traces.ts` | Resumo, gravação e consulta | `summarize`, `saveTrace`, `listTraces`, `getPayload` |
| `schema.ts` | DDL sob demanda, partições, limpeza | `ensureSchema`, `cleanup`, `usedMb` |
| `db.ts` | Pool do Postgres; `setDb` nos testes | `Db`, `getDb` |
| `env.ts` | Variáveis, erros, token de ingestão | `HttpError`, `ingestToken`, `traceTarget` |
| `crypto.ts` | AES-256-GCM com o `botId` como dado autenticado | `encryptSecret`, `decryptSecret` |

`Db` e `BotConnector` são injetados, o que permite testar com PGlite e conectores falsos.

### Compartilhado (`shared/`)

- `trace.ts`: `field` (sem diferenciar maiúsculas), `actionsOf` (quatro fases de ação), `blockName`, `inputLabel`.
- `types.ts`: `Bot`, `TraceSummary`, `TracePage`, `BulkTracingResult`, `Usage`.

### App (`src/`)

```
App                    porta de autenticação
└─ Workspace           bots, bot selecionado (localStorage)
   ├─ TracingControl   liga/desliga o bot selecionado, uso do banco
   ├─ RouterTracing    só roteadores: ativação em lote
   ├─ Monitor          filtros e lista (useTraces → traceFeed → live)
   │  ├─ TraceCard
   │  └─ TraceDetail   ações e JSON
   └─ BotManager       cadastro, edição e exclusão
```

- `api.ts`: `fetch` com prefixo `/api/`; qualquer 401 encerra a sessão na tela.
- `botList.ts`: `topLevelBots` esconde os sub-bots.
- `traceFeed.ts`: consulta a cada 3 s depois de cada resposta, sem SSE nem WebSocket.
- `live.ts`: relê uma sobreposição de 10 s e remove duplicados por `id`.

### Extensão (`extension/`)

| Arquivo | Mundo | Papel |
|---|---|---|
| `lib.js` | página | Lógica pura e interceptação de `WebSocket.send` |
| `panel.js` | página | Ícone que abre o painel flutuante, com botão de minimizar; visível só em `/template/master` |
| `confirm.html`, `confirm.js` | página da extensão | Janela que aprova a ativação |
| `bridge.js` | isolado | Repassa mensagens entre página e processo de fundo |
| `background.js` | processo de fundo | Valida origem e formato; guarda as aprovações; URL do app fixa |
| `app.js` | processo de fundo | Cliente da API: sessão, cadastro (409 vira `PUT`), ativação |

## Rotas

| Rota | Métodos | Acesso |
|---|---|---|
| `/api/ingest/<botId>.<hmac>` | POST (204) | token HMAC |
| `/api/session` | GET, POST, DELETE | GET exige sessão |
| `/api/bots` | GET (`?suggest=`), POST, PUT `?bot=`, DELETE `?bot=[&force=1]` | sessão |
| `/api/traces` | GET `?bot=` ou `?router=[&bot=]`; `user`, `channel`, `from`, `to`, `errors`, `block`, `text`, `beforeAt`+`beforeId`, `afterAt`+`afterId` | sessão |
| `/api/trace` | GET `?bot&id&at` | sessão |
| `/api/tracing` | GET/POST `?bot=` ou `?router=` | sessão |
| `/api/contact` | POST `{bot,id,at,operation}` (`server/contact.ts`) | sessão |
| `/api/block-errors` | GET `?bot=` ou `?router=[&bot=]`; `from`, `to` | sessão |
| `/api/expire` | GET (Vercel Schedules, a cada 30 min) | `Bearer CRON_SECRET` |
| `/api/usage` | GET | sessão |
| `/api/cleanup` | GET (cron diário, 04:00 UTC) | `Bearer CRON_SECRET` |

## Fluxos

### Ativar o tracing

```mermaid
sequenceDiagram
    participant App as App ou extensão
    participant API
    participant Blip
    participant DB
    App->>API: POST /api/tracing {enabled}
    API->>Blip: lê os 2 buckets do Builder
    API->>Blip: get configuration/caller (Application)
    API->>DB: backup das Trace* e do documento cifrado
    API->>Blip: grava os 2 buckets
    API->>Blip: set Application só com as Trace* trocadas
    API->>Blip: relê; se algo mais mudou, restaura e responde 502
    API-->>App: {working, published}
```

`published` no estado é o **bot em execução** (`Application`); só cai para o bucket publicado quando não há `Application`. Desativar restaura apenas onde o `TraceTarget` é exatamente o atual.

### Receber e listar traces

```mermaid
sequenceDiagram
    participant Bot
    participant API
    participant DB
    participant UI
    Bot->>API: POST /api/ingest/<token>
    API->>API: confere HMAC, tamanho (4,5 MB) e JSON
    API->>DB: resumo + payload bruto
    UI->>API: GET /api/traces?router= (a cada 3 s)
    API->>DB: até 50 itens dos últimos 7 dias
    API-->>UI: {items, hasMore}
```

Na visão do roteador entram o próprio roteador e os sub-bots vinculados.

### Extensão: listar e ativar

1. `createSession` guarda o WebSocket que o portal usa para falar com `postmaster@portal.blip.ai`.
2. `get lime://<roteador>@msging.net/configuration/caller` devolve os sub-bots.
3. Confere a sessão no app e pede a aprovação em `confirm.html` antes de buscar qualquer chave.
4. Para cada marcado, em lotes de 5: `get /applications/<bot>` devolve `accessKey`; a chave é `Key base64(shortName:atob(accessKey))`.
5. `panel → bridge → background → API`: cadastra com `routerId` e ativa.

## Banco

| Tabela | Conteúdo |
|---|---|
| `traces` | resumo e payload; particionada por dia; chave `(received_at, id)` |
| `bots` | nome, tenant, chave cifrada, `router_id` |
| `tracing_backup` | originais das `Trace*` por `(bot_id, version)`: `working`, `published`, `application` |
| `tracing_expiry` | horário em que o tracing de cada bot é desligado |
| `login_failures` | 5 falhas em 15 min bloqueiam o IP |

Retenção de 7 dias; acima de 800 MB os dias mais antigos saem antes.

## Variáveis de ambiente

`DATABASE_URL`, `PUBLIC_BASE_URL`, `TRACE_INGEST_SECRET`, `CRON_SECRET`, `CREDENTIALS_ENCRYPTION_KEY` (64 hexadecimais), `APP_PASSWORD`, `SESSION_SECRET`. `BEHOLDER_DEMO` é definida por `npm run demo`.

## Convenções

- Comandos: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run demo`.
- O GitHub Actions (`.github/workflows/ci.yml`) roda `lint`, testes e `build`. O `buildCommand` da `vercel.json` repete os três, então um erro impede o deploy.
- Specs em `docs/specs/`, TDD, código em inglês sem comentários, commits em Conventional Commits pt-BR.
- `handler()` transforma `HttpError` em `{error}`; outros erros viram 500 e só o nome da classe vai para o log.
- POST e PUT exigem `application/json`.

## Armadilhas

### Segurança

- Um script em uma página `*.blip.ai` pode pedir uma confirmação, mas não aprová-la. Aprovado um bot, ele ainda pode disputar o envio com outra chave desse bot.
- A chave do sub-bot passa pelo mundo da página e por `window.postMessage`.
- A extensão só atualiza um bot já cadastrado se a janela de confirmação mostrou a atualização; o nome e o ambiente são mantidos.
- Desativar um único bot pela tela não pede confirmação.

### Comportamento

- Se a gravação do `Application` falhar, os buckets já apontam para o app: o estado fica parcial, e repetir ou desativar resolve.
- Cópias antigas `application-document` podem existir em `tracing_backup`; nada as grava nem lê.
- Sem `settings.flow` no `Application`, a gravação é pulada em silêncio e o estado fica inativo.
- Depois de trocar `PUBLIC_BASE_URL` ou o segredo, desativar não faz nada e excluir responde 409 até ativar e desativar de novo.
- `deleteBot` usa um único comando SQL porque `Db` não tem transação.
- Ao vivo, um trace que apareça com horário mais de 10 s anterior ao mais novo só entra quando a consulta reinicia.
- `tsconfig.json` não inclui `extension/`: o `tsc` não verifica `lib.spec.ts`.
- Bot sem ambiente classificado só é reconhecido como produção pelo `prd` no nome.

### Documentação desatualizada

- O formato do trace foi inferido de clientes antigos, por isso a leitura em `shared/trace.ts` é tolerante. Um trace real já foi recebido.

## Onde mexer

| Para | Arquivos |
|---|---|
| Novo dado no trace | `shared/trace.ts`, `server/traces.ts`, `shared/types.ts`, `src/TraceCard.tsx`, `src/TraceDetail.tsx` |
| Nova rota | `server/handlers.ts`, `api/<nome>.ts`, `ROUTES` em `dev/api.ts` |
| Mudar a ativação | `server/tracing.ts`, `server/blip.ts`, `server/tracing.spec.ts` |
| Novo campo de bot | `server/schema.ts`, `server/bots.ts`, `shared/types.ts`, `src/BotManager.tsx` |
| Mudar a extensão | `extension/lib.js` ou `app.js` com teste em `lib.spec.ts`; recarregar em `chrome://extensions` |
| Mudar a ativação ou os dados do usuário | `src/RouterTracing.tsx`, `src/TracingSwitch.tsx`, `src/activation.ts`, `src/UserPanel.tsx`, `src/variables.ts` (spec 007) |
| Mudar o visual | `src/styles.css`, `src/assets/`, `public/favicon.svg`, estilos em `extension/panel.js` e `confirm.html` (spec 006) |
| Mudar o domínio do app | `extension/background.js`, `host_permissions` em `manifest.json`, `PUBLIC_BASE_URL` |
