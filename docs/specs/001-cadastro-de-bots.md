# 001 — Cadastro de bots

**Status:** done

## Objetivo

Cadastrar os chatbots pela própria aplicação e alternar entre eles, sem editar o `.env` a cada projeto.

## Contrato

| Rota | Entrada | Saída | Erros |
| --- | --- | --- | --- |
| `POST /api/session` | `{ password }` | cookie de sessão | `401`, `429` |
| `GET /api/bots` | — | `[{ botId, name, tenant }]` | — |
| `POST /api/bots` | `{ botId, name, tenant?, authorizationKey }` | `201` | `400` inválido, `409` já existe, `502` Blip recusou |
| `PUT /api/bots?bot=` | `{ name, tenant?, authorizationKey? }` | `200` | `400`, `404`, `502` |
| `DELETE /api/bots?bot=[&force=1]` | — | `204` | `404`, `409` tracing ativo, `502` não foi possível confirmar no Blip |

`/api/traces`, `/api/trace` e `/api/tracing` passam a exigir `?bot=`. A ingestão passa a ser `/api/ingest/<botId>.<assinatura>`.

## Regras

- O app exige senha (`APP_PASSWORD`). Só a ingestão e o cron ficam fora da sessão.
- Stack: Vercel Functions + Postgres. Do `CLAUDE.md` valem o processo e o estilo.
- A tela tem um seletor de bot. O servidor não guarda "bot ativo".
- `botId` é o identificador do bot no Blip e não muda depois do cadastro.
- `tenant` aceita só letras minúsculas, números e hífen. A URL é montada no servidor: `https://{tenant}.http.msging.net/commands`, ou `https://http.msging.net/commands` sem tenant.
- A chave é cifrada no banco (AES-256-GCM), nunca é devolvida pela API nem registrada em log.
- Na edição, chave em branco mantém a atual. Trocar o tenant exige informar a chave de novo.
- Ao salvar, a conexão é testada apenas com leitura. Configuração nunca salva no Builder (código 67) conta como vazia (`server/blip.spec.ts`).
- A assinatura da URL de ingestão é um HMAC do `botId` com `TRACE_INGEST_SECRET`.
- Excluir é recusado enquanto o tracing estiver ativo (`409`) ou se não der para confirmar no Blip (`502`). A tela pede confirmação, e os traces do bot são apagados junto.
- Quando não dá para confirmar (bot removido no Blip, chave revogada), a tela oferece **Excluir mesmo assim** (`force=1`), avisando que o bot, se ainda existir, pode continuar apontando para cá e que o destino original salvo será perdido.
- `force` nunca apaga um bot com tracing confirmado como ativo e vale só para o próprio bot: os sub-bots de um roteador seguem com a checagem normal. Se um sub-bot não puder ser confirmado, excluir o roteador responde `409` pedindo para excluir o sub-bot antes.
- Variáveis de ambiente: `DATABASE_URL`, `PUBLIC_BASE_URL`, `TRACE_INGEST_SECRET`, `CRON_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, `APP_PASSWORD` e `SESSION_SECRET`. As três `BLIP_*` deixam de existir.
- O modo de demonstração nunca chama o Blip real.
- A ativação grava as mesmas quatro variáveis da extensão oficial (`TraceTargetType`, `TraceMode`, `TraceTarget` e `TraceCacheMode`) e a desativação restaura as quatro (`tests/server.test.ts`).

## Critérios de aceite

Os testes ficam em `server/bots.spec.ts`, salvo indicação.

- [x] Nenhuma resposta contém a chave, e o banco não a guarda em texto puro.
- [x] `tenant` malicioso é recusado.
- [x] Trocar o tenant sem informar a chave é recusado.
- [x] Chave recusada pelo Blip não é salva.
- [x] Traces de dois bots não se misturam na lista, no detalhe nem na ingestão.
- [x] A assinatura de um bot não grava no outro.
- [x] Excluir com tracing ativo é recusado.
- [x] Sem confirmação no Blip, a exclusão forçada apaga o bot; com tracing confirmado como ativo, continua recusada.
- [x] Sem sessão, as rotas respondem `401`.
- [x] Trocar de bot na tela descarta respostas atrasadas do anterior (`src/traceFeed.spec.ts`).

## Tarefas (cada uma começa pelo teste vermelho)

- [x] Cifrar e decifrar a chave.
- [x] Criar, listar, editar e excluir bots.
- [x] Ingestão assinada por bot.
- [x] Consultas e ativação por bot.
- [x] Seletor e formulário na tela.
- [x] Atualizar demonstração, `.env.example` e `README.md`.
- [x] Instalar e configurar o ESLint, exigido pelo checklist do `CLAUDE.md`.

## Pendências

1. O código anterior a esta spec tem comentários em português e indentação de 2 espaços; o ajuste fica para uma tarefa separada.
