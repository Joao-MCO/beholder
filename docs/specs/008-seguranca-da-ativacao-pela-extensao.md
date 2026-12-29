# 008 — Segurança da ativação pela extensão

**Status:** done

## Objetivo

Não sobrescrever um bot já cadastrado sem avisar e reconhecer bots de produção sem depender do nome.

## Contrato

| Rota | Mudança | Erros |
| --- | --- | --- |
| `GET /api/bots` | cada bot passa a trazer `environment` (`production`, `test` ou `null`) | — |
| `POST /api/bots`, `PUT /api/bots?bot=` | aceitam `environment` opcional. `PUT` sem o campo mantém o valor atual | `400` valor inválido |

## Regras

- Antes de abrir a janela de confirmação, o processo de fundo consulta `GET /api/bots`. A consulta não passa pela página do portal.
- A janela marca cada bot já cadastrado como **será atualizado**, mostrando o nome e o roteador atuais quando forem diferentes.
- Se a consulta falhar, a confirmação não abre.
- A atualização pela extensão mantém o nome e o ambiente cadastrados. Troca a chave, o roteador e o `tenant`, que acompanha a chave. A janela mostra a troca de `tenant`.
- A aprovação registra quais bots podem ser atualizados. Um `409` para um bot que não foi aprovado como atualização vira erro, sem `PUT`.
- Bot com `environment` `production` conta como produção e com `test` não conta. Bot sem cadastro ou com `null` segue a regra do `prd` no nome.
- Na tela de bots há um campo "Ambiente". Bots existentes começam sem classificação (`null`).

## Critérios de aceite

- [x] A janela recebe quais bots já existem. (`extension/background.spec.ts`)
- [x] A janela mostra a atualização e a troca de roteador. (`extension/confirm.spec.ts`)
- [x] Atualizar pela extensão não troca o nome nem o ambiente. (`extension/lib.spec.ts`)
- [x] Um `409` não aprovado como atualização não gera `PUT`. (`extension/background.spec.ts`)
- [x] `environment` inválido é recusado e o valor é devolvido na lista. (`server/bots.spec.ts`)

## Tarefas (cada uma começa pelo teste vermelho)

- [x] Campo `environment` no banco, na API e na tela.
- [x] Consulta dos cadastrados no processo de fundo.
- [x] Avisos na janela de confirmação.
- [x] Manter o nome na atualização.

## Riscos

- O nome e o roteador mostrados na janela podem mudar antes da ativação.

## Pendências

1. A extensão deve manter o nome já cadastrado? Até a resposta, vale o proposto: mantém.
