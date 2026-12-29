# 003 — Confirmação de ativação na extensão

**Status:** approved

## Objetivo

Impedir que um script qualquer de uma página `*.blip.ai` cadastre ou sobrescreva bots no Beholder pela extensão sem o usuário perceber.

## Fluxo

1. O usuário marca os sub-bots no painel e clica em **Ativar marcados**.
2. A extensão abre uma janela própria (`confirm.html`) com o roteador e os bots marcados, antes de buscar qualquer chave.
3. O usuário clica em **Ativar** ou **Cancelar**. Fechar a janela cancela.
4. Aprovado, a ativação segue como na spec 002.

## Contrato

Mensagens da página para o processo de fundo:

- `{ type: "authorize", router, bots: [{ botId, name, tenant }] }` devolve o id do pedido.
- `{ type: "authorization", id }` devolve `pending`, `approved` ou `denied`.
- `{ type: "activate", router, bot }` só passa com aprovação.

Mensagens aceitas apenas de `confirm.html`: `describe` e `decide`.

## Regras

- A aprovação vale para a aba, o roteador, o bot e o tenant listados, uma única vez, por 10 minutos.
- Um pedido pendente por aba.
- A janela avisa quantos bots parecem ser de produção; substitui o `window.confirm` do painel.
- Os nomes vêm da página e são exibidos como texto, nunca como HTML.

## Critérios de aceite

- [x] `activate` sem aprovação é recusado, sem chamar o app. (`extension/background.spec.ts`)
- [x] A aprovação não serve para outro bot, roteador, tenant ou aba, nem uma segunda vez. (`extension/background.spec.ts`)
- [x] A decisão enviada pela página é recusada. (`extension/background.spec.ts`)
- [x] Fechar a janela cancela o pedido. (`extension/background.spec.ts`)
- [x] O painel pede a confirmação antes de buscar chaves. (`extension/lib.spec.ts`)
- [x] A ponte repassa só as mensagens da própria janela. (`extension/bridge.spec.ts`)
- [x] Ativação real no portal, com a janela de confirmação. (teste manual)

## Riscos

- A chave do sub-bot continua passando pela página, onde outros scripts podem lê-la.
- Um script pode disputar o envio de um bot já aprovado com outra chave desse mesmo bot.
