# 002 — Tracing de roteadores

**Status:** approved

## Objetivo

Cadastrar um roteador, informar uma vez a chave de cada sub-bot usado, ativar ou desativar o tracing em lote e ver os traces reunidos.

## O que se sabe

- O fluxo roda nos sub-bots: no teste, a resposta a um "Oi" no roteador veio do `formprd`. Ativar só o roteador não produz traces.
- A extensão oficial mostra por mensagem `owner`, `user` (identidade de túnel), `input`, `states`, ações de entrada e saída também no nível do trace, `warning` e `error`. O nosso app ainda não recebeu um trace real.
- O portal recusa registro de plugin pelas configurações avançadas, então o app não usa a sessão do portal.
- A chave do roteador não deu acesso à configuração com os sub-bots. O bucket `bbd-router-context-v1` tem uma lista, mas incompleta, de 18/12 e de origem desconhecida.

## Contrato

- `GET tracing?router=<id>`: estado de cada sub-bot (`botId`, `working`, `published`, `error`).
- `POST tracing?router=<id>` com `{ enabled, bots }`: ativa ou desativa os escolhidos; recusa bot fora do roteador.
- `POST tracing?bot=<id>` com `enabled: true` em um roteador: 409.
- `GET traces?router=<id>[&bot=<id>]`: traces reunidos, cada um com `botId`.
- `GET bots?suggest=<id>`: identificadores e nomes que o roteador conhece.
- `POST` e `PUT bots` aceitam `routerId`.

## Regras

- O usuário monta a lista de sub-bots. O bucket, quando existir, só sugere nomes e identificadores editáveis.
- Cada sub-bot pertence a um roteador por vez, e não há roteador dentro de roteador.
- A visão do roteador mostra todos os traces dos sub-bots vinculados, inclusive conversas que chegaram a eles por outro roteador.
- A chave de cada sub-bot é informada uma vez e guardada como a dos demais bots.
- A origem do trace vem da URL de ingestão; o roteador vem do vínculo no cadastro.
- A ativação age nos sub-bots escolhidos, nunca no roteador. Nenhum vem marcado por padrão.
- A visão do roteador ordena os traces de todos os sub-bots juntos e mostra o nome de cada um.
- Ativar e desativar em lote mostram o resultado de cada sub-bot; uma falha não esconde as outras.
- Excluir um roteador com sub-bots ativos é recusado.
- `warning` e as ações no nível do trace passam a ser exibidos.
- A página de diagnóstico do plugin é removida.

## Critérios de aceite

- [x] Ativar três sub-bots grava a configuração dos três e não toca nos demais. (`server/router.spec.ts`)
- [x] Falha em um sub-bot não impede os outros e aparece no resultado. (`server/router.spec.ts`)
- [x] A visão do roteador mostra de qual sub-bot é cada trace. (`server/router.spec.ts`)
- [x] Desativar restaura o destino anterior de cada um. (`server/router.spec.ts`)
- [x] Trace com `warning` ou ação no nível do trace aparece na tela. (`server/router.spec.ts`)

## Tarefas

- [ ] Receber um trace real de um bot próprio. As demais foram implementadas antes, a pedido do usuário; o formato do trace segue sem validação.
- [x] Vincular sub-bots a um roteador (`ALTER TABLE bots ADD COLUMN IF NOT EXISTS`).
- [x] Ativar e desativar em lote.
- [x] Visão reunida com filtro por bot.
- [x] Exibir `warning` e ações do trace; remover o diagnóstico do plugin.

## Fora do escopo

Modo Tracking, filtrar por usuário com um clique, abrir contato e zerar contexto ficam para specs próprias.

## Pendências

1. É preciso republicar o fluxo de cada sub-bot? A tela pede a republicação até o teste real responder.
2. Quem grava o `bbd-router-context-v1`? Até saber, ele só alimenta sugestões.
