# 010 — Análise dos traces

**Status:** approved

## Objetivo

Achar traces por bloco ou texto, ver o caminho de um usuário e saber em quais blocos o bot mais falha.

## Contrato

| Rota | Mudança | Saída | Erros |
| --- | --- | --- | --- |
| `GET /api/traces` | filtros `block` e `text` | como hoje | `400` texto com menos de 3 caracteres |
| `GET /api/block-errors?bot=` ou `?router=` | `from`, `to` | `[{ botId, block, errors, total }]` | `400`, `404` |

## Regras

- `block` procura no nome dos blocos do resumo, sem diferenciar maiúsculas.
- `text` procura no payload guardado.
- Os erros por bloco contam, no período, quantas passagens pelo bloco tiveram erro, ordenados por erros. Usam os mesmos 7 dias da lista.
- A linha do tempo abre a partir de um trace e mostra os traces do mesmo usuário em ordem crescente, incluindo os sub-bots do roteador, com o caminho pelos blocos.
- Tudo usa o que já está guardado, então vale para os traces antigos.

## Critérios de aceite

- [x] Os filtros `block` e `text` tratam `%` e `_` como texto. (`tests/server.test.ts`)
- [x] A contagem de erros por bloco respeita bot, roteador e período. (`tests/server.test.ts`)
- [ ] A linha do tempo ordena e junta os sub-bots. (`src/timeline.spec.ts`)

## Tarefas (cada uma começa pelo teste vermelho)

- [x] Filtro por bloco.
- [x] Busca por texto.
- [x] Erros por bloco: rota e tela.
- [ ] Linha do tempo.

## Riscos

- A busca no payload lê muito dado perto do limite de 800 MB. Medir antes de publicar.
- Um resumo com o caractere NUL escapado não converte para `jsonb`. A consulta por bloco precisa tratar isso, com teste.
- Só os 200 primeiros blocos de cada trace entram no resumo.

## Pendências

1. Buscar no payload inteiro ou só na entrada do usuário? Até a resposta, payload inteiro.
2. O mesmo usuário tem o mesmo valor de `user` em todos os sub-bots? Roteadores podem usar identidades de túnel diferentes. Até confirmar com traces reais, a linha do tempo não é implementada. Em 29/12/2026 o roteador de teste tinha um único trace, de um sub-bot, o que não permite confirmar.
