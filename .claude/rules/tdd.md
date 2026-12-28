# TDD obrigatório para nova funcionalidade

Mudança de comportamento só é implementada depois de um teste vermelho. Refatoração sem mudança
de comportamento está fora deste ciclo, mas a suíte precisa continuar verde.

## Ciclo

```
1. [SPEC]        Ler a spec em docs/specs/. Os critérios de aceite viram casos de teste.
2. [PERGUNTAR]   Edge cases além dos da spec? Aguardar resposta.
3. [RED]         Escrever os testes (happy path + edge cases).
4. [CONFIRMAR]   npx vitest run <arquivo>  -> precisa FALHAR pelo motivo certo
5. [IMPLEMENTAR] Menor código que passa.
6. [GREEN]       npx vitest run <arquivo>  -> passa
7. [SUITE]       vitest run completo
8. [TIPOS]       npx tsc --noEmit
9. [LINT]        npx eslint .
10.[SPEC]        Marcar a tarefa e o critério de aceite na spec.
```

Comandos com o gerenciador de pacotes escolhido no `init` do shark-setup funcionam igual
(`yarn test run`, `npm run test run`, `pnpm test run`, `bun run test run`).

## Onde ficam os testes

Ao lado do fonte, sufixo `.spec.ts`:

```
src/models/identity.vo.ts
src/models/identity.vo.spec.ts      <- exemplo real do boilerplate
src/services/sessions.service.ts
src/services/sessions.service.spec.ts
```

Fixtures/dados de teste ficam na mesma pasta do spec (pares de chaves RSA, templates e payloads
podem ser gerados no `beforeAll`). Nada de dado de produção em teste.

## Camadas

| Camada        | Como                                                                                                                  | Quando                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Unit          | Vitest puro                                                                                                           | Value objects, helpers e formatters (`src/models`, `src/helpers`) |
| Service       | `vi.mock("../database")` e `vi.mock("../providers")` — `mongoDb` e `ProviderFactory` são singletons importados direto | Toda lógica de `src/services`                                     |
| Rota          | Handler do `EdgeController` chamado direto com `{ req, res }` fake — sem subir Express                                | Todo contrato HTTP novo                                           |
| Ponta a ponta | Blip/MongoDB reais em ambiente controlado                                                                             | Antes de entregar, na homologação                                 |

-   Nada de rede real em teste: mock das chamadas Blip (classe `Blip` via factory) e das coleções
    Mongo.
-   Teste de rota valida o payload que chega no handler e o status/body que volta.

Tarefa não concluída se `vitest run`, `tsc --noEmit` ou `eslint` falharem.
