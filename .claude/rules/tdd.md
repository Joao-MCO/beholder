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

## Onde ficam os testes

Ao lado do fonte, sufixo `.spec.ts` (ex.: `server/tracing.ts` e `server/tracing.spec.ts`). Testes de ponta a ponta do servidor ficam em `tests/`.

## Camadas

| Camada    | Como                                                     |
| --------- | -------------------------------------------------------- |
| Unit      | Vitest puro (`shared/`, funções de `src/`)               |
| Servidor  | PGlite e `BotConnector` ou `ConfigStore` falsos          |
| Extensão  | `chrome`, `window` e `fetch` falsos com `vi.stubGlobal`  |
| Homologação | Blip real em bot DEV, só quando pedido                 |

Nada de rede real nem dado de produção em teste.

Tarefa não concluída se `npm test`, `npm run typecheck` ou `npm run lint` falharem.
