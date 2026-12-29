# CLAUDE.md — Beholder

Recebe os traces dos bots da Blip, guarda por 7 dias e mostra em um app React. Uma extensão do Chrome cadastra e ativa os sub-bots de um roteador. Roda na Vercel com Postgres (Neon).

- Uso, publicação e variáveis de ambiente: [README.md](README.md).
- Arquitetura, fluxos, armadilhas e onde mexer: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).
- Specs: `docs/specs/`. **Antes de implementar, leia a spec da tarefa.** Sem spec aprovada, escreva a spec primeiro.

## Stack

Node >= 22, TypeScript, ESM, React, Vite, Vercel Functions, Postgres (`pg`; PGlite em dev e testes), Vitest, ESLint e extensão Manifest V3 em JavaScript sem build.

## Comandos

```bash
npm install
npm run demo       # dados sintéticos em memória, sem .env
npm run dev        # usa o .env
npm test
npm run typecheck  # não cobre extension/
npm run lint
npm run build
```

## Camadas

- `api/*.ts` são invólucros; a lógica HTTP fica em `server/handlers.ts` e as regras nos demais módulos de `server/`.
- `Db` e `BotConnector` são injetados: teste com PGlite e conectores falsos.
- Tipos usados pelos dois lados ficam em `shared/`.

## Regras inegociáveis

- Código em inglês; português só em `.md`, textos exibidos ao usuário e nomes de teste já existentes.
- Zero comentário em código novo. Siga a indentação do arquivo que estiver editando.
- Nunca use `any`.
- Chave de bot só cifrada no banco; nunca em resposta da API, log ou tela.
- Ambiente de demonstração e testes nunca chamam o Blip real.
- Não ative, desative nem exclua bots reais sem pedido explícito.

## Checklist para concluir tarefa

- `npm test`, `npm run typecheck` e `npm run lint` limpos.
- Rota, variável ou fluxo alterado: atualizar `README.md`, a spec e o mapa do código.

## Regras detalhadas

- @.claude/rules/specs.md
- @.claude/rules/tdd.md
- @.claude/rules/code-readability.md
- @.claude/rules/commits.md
- @.claude/rules/blip.md
