# Legibilidade de código

Código se explica pelos nomes. Comentário não é ferramenta de legibilidade aqui.

## Zero comentário

-   Nenhum comentário em código ou teste. Únicas exceções: pragmas de lint (`eslint-disable`
    pontual, com motivo) e `TODO`/`FIXME` de uma linha dizendo o que falta fazer (sem data, sem
    assinatura).
-   Proibido: repetir o que a linha faz, narrar passos, cabeçalho de seção, bloco de abertura de
    arquivo, justificar decisão de design. Isso vai para README, openapi ou mensagem de commit.
-   Teste não leva comentário. O nome do `it()` é a frase.
-   Antes de pensar em comentário: renomeie, extraia função, nomeie a variável.

## Nomes descrevem intenção, não tipo

```ts
const openSessions = sessions.filter((session) => session.status === "open");
const isDeliveryTracked = typeof message.delivery?.deliveryStatus === "string";
```

Evite: `arr`, `flag`, `n`, `data2`, `result` genérico.

## Sem abreviações

| Proibido             | Usar                                             |
| -------------------- | ------------------------------------------------ |
| `resp`, `rsp`        | `response` (`res` só no ctx do `EdgeController`) |
| `tmp`, `temp`, `aux` | nome do que o valor representa                   |
| `obj`                | nome da entidade (`session`, `campaign`)         |
| `val`, `v`           | nome do valor (`identityId`, `tunnelIdentity`)   |
| `str`, `s`           | `rawIdentity`, `fullIdentity`                    |
| `e` em catch         | `error`                                          |

`req`/`res` são os nomes do contexto do `EdgeController` e podem ser desestruturados assim no
handler; no resto do código, nomes completos.

## Booleans nomeados

```ts
const isSessionOpen = session.status === "open";
const hasBodyParameters = bodyParameters.length > 0;
if (isSessionOpen && hasBodyParameters) {
    // ...
}
```

## Funções pequenas e explícitas

-   Uma função, uma responsabilidade. Rota não sabe de Mongo; service não monta resposta HTTP.
-   `reduce` com parâmetros nomeados pelo significado:
    `(sentCount, message) => (message.status === "sent" ? sentCount + 1 : sentCount)`.
-   Sem `else` depois de `return`; prefira early return.
