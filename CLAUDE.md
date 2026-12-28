# CLAUDE.md — API SharkDev <> Blip

API REST que serve o bot na Blip: abre/fecha sessões de atendimento, envia mensagens de template, sincroniza entrega e administra campanhas — persistindo tudo em MongoDB. Roda como Node standalone ou serverless na Vercel. Este arquivo entra no projeto gerado quando o agente Claude Code é escolhido no `init` do shark-setup.

Documentação oficial: [`README.md`](./README.md) (endpoints, envs, auth, modelos, deploy) e [`openapi/openapi.yaml`](./openapi/openapi.yaml) (contratos HTTP). Mantenha as duas atualizadas ao alterar rotas.

Specs de cada funcionalidade ficam em `docs/specs/`. **Antes de implementar, leia a spec da tarefa.** Sem spec aprovada, escreva a spec primeiro (ver `@.claude/rules/specs.md`).

## Visão geral do código

O fluxo de uma request é: bootstrap (`src/main.ts`) → middlewares globais (HTTPS, logging, auditoria, rate limit, `basicAuth`) → rotas auto-carregadas em `src/http/routes` → serviços em `src/services` → MongoDB (`src/database`) e providers Blip/Flows (`src/providers`).

Arquitetura, fluxos, pegadinhas e guia de navegação estão em [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).

## Stack

- Node >= 22 (`engines`), TypeScript, ESM (`module: nodenext`), build com `tsc` → `build/`
- Express 5 sob o micro-framework interno `src/_framework` (`HttpServer` + `EdgeController`) — código do projeto, não runtime externo
- MongoDB (driver oficial) via singleton `mongoDb` (`src/database`), Zod 4 e `env-var`
- Vitest; ESLint (airbnb-base) + Prettier — sem `.prettierrc`, o estilo vem dos defaults + `.editorconfig` (4 espaços, LF)
- Deploy: Vercel serverless (`api/index.ts`, região `gru1`, crons no `vercel.json`) ou Node standalone

## Comandos

O gerenciador de pacotes foi escolhido no `init` do shark-setup — siga o lockfile do projeto (package-lock / yarn.lock / pnpm-lock / bun.lock). Exemplos com yarn:

```bash
yarn install        # nenhum lockfile? rode primeiro
yarn dev            # tsx watch --env-file=.env src/server.ts
yarn build          # tsc → build/
yarn start          # node --env-file=.env build/server.js
yarn test run       # vitest; sem "run" fica em watch
yarn docs:validate  # valida a spec OpenAPI (swagger-cli)
yarn docs           # bundle → openapi/openapi.bundled.yaml
```

- `dev`/`start` injetam o `.env` com `--env-file`: **nunca rode** `tsx src/server.ts` direto — envs são `required()` e o app quebra na hora.
- `src/server.ts` = standalone; `api/index.ts` = entrada serverless da Vercel. Ambos usam `bootstrap()` (`src/main.ts`).

## Convenção de rotas e camadas

- Rota = arquivo `src/**/*.routes.ts` com `export default` de um `EdgeController` — o `autoLoadControllers` registra no bootstrap, sem editar `main.ts`. Com `NODE_ENV=production` o auto-load varre `build/`, não `src/`.
- `register({ path, method, handler, schema? })`: `schema` Zod (opcional) valida `req.body` → 422; dados validados ficam em `ctx.validatedSchema`.
- Rotas são finas: validam/encaminham para um `src/services/*`; regra de negócio NUNCA no handler.
- Novas rotas nascem protegidas: `basicAuth` compara `Authorization: Bearer` com `env.AUTH_TOKEN`; isenções vão em `basic-auth.middleware.ts` (`/api/ping`, `/api/flows*`). `/api/cron/*` não é isento: valida `CRON_SECRET`/`CRON_SECRET_ACTORS` em escopo separado (token de cron não abre rota protegida e vice-versa).
- Erros: lance `AppError`/`IdentityError`/`ExternalApiError` (`src/helpers`) e deixe o `handleError` gerar o envelope JSON padrão — não capture silenciosamente no handler.

## Regras inegociáveis

- **Código em inglês**; português só em `.md`, strings exibidas ao usuário e dados de domínio (ex.: `typesDict` em `models`).
- **NUNCA** leia `process.env` fora de `src/config/environment.ts` (env-var). Envs novas de integração entram pela declaração do provider, não na mão.
- Importe o `z` de `src/_framework/zod` (`zod/v4` com mensagens em pt-BR), nunca de `"zod"` direto.
- **NUNCA** use `any` — exceção pontual exige `eslint-disable @typescript-eslint/no-explicit-any` com motivo (ex. legados: `_framework`, `blip.provider.ts`).
- **NUNCA** coloque chave privada, passphrase ou token em código ou log. As credenciais do WhatsApp Flows entram por `config/environment.ts` (`FLOWS_PRIVATE_KEY`/`FLOWS_PASSPHRASE` e, quando homolog, `*_HOMOLOG`), consumidas por `src/services/flows.service.ts` — nada sensível é versionado (o `.gitignore` do boilerplate cobre `.env*`).
- Zero comentário no código (preferindo nomes autoexplicativos; únicas exceções: pragmas de lint e `TODO`/`FIXME` de uma linha).
- Reutilize os contratos Blip de `src/providers/blip/blip.provider.types.ts` e os modelos de `src/models` — não duplique tipos.
- Acesso a dados somente pelas coleções tipadas de `src/database` (`getSessionCollection()`, `getMessageCollection()`, `getCampaignCollection()`) — não crie `MongoClient` próprio.
- Chamadas à Blip passam por `ProviderFactory.blipProvider()` (LIME via `runCommand`, axios); com `LOG=true` cada comando loga URL/body/response (não deixe `LOG`=true ativo em produção).

## Integrações opt-in

- Integrações novas (ex.: tiny-erp, cv, hubspot, blip-flows) devem ser criadas como provider no repositório do shark-setup (`provider.json` + `templates/*.stub`) — não escreva integração à mão no projeto gerado.
- O `provider.json` define envs (chegam em `.env`/`.env.example` e `config/environment.ts` do projeto), dependências e o método da `ProviderFactory` gerada (`src/providers/providers.factory.ts`).

## Checklist para concluir tarefa

- Testes passando (`yarn test run`), `npx tsc --noEmit` limpo, `npx eslint .` limpo.
- Rotas/modelos alterados → README.md e openapi/openapi.yaml atualizados.
- Commits em Conventional Commits pt-BR (commitizen + commitlint configurados; `yarn husky:prepare` instala os hooks).

## Regras detalhadas

| Arquivo                             | Assunto                                                |
| ----------------------------------- | ------------------------------------------------------ |
| `.claude/rules/specs.md`            | Como escrever e seguir specs                           |
| `.claude/rules/tdd.md`              | Ciclo Red → Green, onde ficam os testes                |
| `.claude/rules/code-readability.md` | Nomes, booleans, zero comentário                       |
| `.claude/rules/commits.md`          | Conventional Commits em pt-BR                          |
| `.claude/rules/whatsapp-flows.md`   | Callback do Flows: criptografia, actions e credenciais |
| `.claude/rules/blip.md`             | Chamadas ao roteador Blip (LIME commands)              |

Importação das regras:

- @.claude/rules/specs.md
- @.claude/rules/tdd.md
- @.claude/rules/code-readability.md
- @.claude/rules/commits.md
- @.claude/rules/whatsapp-flows.md
- @.claude/rules/blip.md

## Skills

Rodam só quando chamadas explicitamente (`disable-model-invocation`):

| Skill           | Quando usar                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------- |
| `/conformidade` | Validar o projeto contra este arquivo e `.claude/rules`; devolve veredito + plano de ação     |
| `/documentacao` | Gerar a documentação da API para ClickUp/Notion, gravada fora do repositório                  |
| `/seguranca`    | Auditoria de segurança com relatório gravado fora do repositório                              |

Parâmetros da execução (escopo, diretório de saída, nível de rigor) vão na mesma mensagem: `/seguranca escopo src/services`.

## Referências

- `README.md` — endpoints, auth, envs, collections Mongo, códigos de erro e deploy
- `openapi/openapi.yaml` — contratos das rotas (`Session`, `Message`, `Campaign`)
- `src/boilerplate/README.md` no repositório do shark-setup — por quê de cada arquivo
