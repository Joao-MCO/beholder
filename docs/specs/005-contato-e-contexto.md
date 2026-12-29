# 005 — Contato e contexto do usuário

**Status:** approved

## Objetivo

A partir de um trace, ver e alterar as variáveis de contexto e o contato do usuário, e zerar o contexto.

## Contrato

`POST /api/contact` com `{ bot, id, at, operation }` (`id` e `at` do trace):

| `operation` | Dados extras |
| --- | --- |
| `read` | — |
| `setVariable` | `name`, `value`, `type` |
| `deleteVariable` | `name` |
| `resetContext` | — |
| `saveContact` | `name`, `email`, `phoneNumber`, `extras` |

Todas devolvem `{ identity, owner, variables, contact }`. Erros: `400`, `401`, `404`, `409` dono não cadastrado, `502` Blip.

## Regras

- O usuário e o dono vêm do trace salvo; o identificador não vai na URL.
- O dono (`owner` do trace) define a chave usada. Ele precisa estar cadastrado no app. Sem `owner`, vale o bot do trace.
- Contexto: `postmaster@builder.msging.net`, `/contexts/{identity}`. A edição preserva o tipo; variável nova é `text/plain`.
- Contato: `postmaster@crm.msging.net`, com `merge` e `extras` completo.
- **Zerar contexto** apaga todas as variáveis, em lotes de 5, relê a lista e informa as que sobrarem. Nome e extras ficam.
- Apagar variável e zerar pedem confirmação.
- Nada de contato ou contexto é guardado nem registrado em log.

## Critérios de aceite

- [x] O dono do trace define o bot usado, e um dono não cadastrado é recusado. (`server/contact.spec.ts`)
- [x] Sem sessão, `401`. (`server/contact.spec.ts`)
- [x] Zerar apaga tudo e informa falhas parciais. (`server/contact.spec.ts`)
- [x] Os comandos usam os destinos documentados, preservam o tipo e tratam "não encontrado" como vazio. (`server/contact.spec.ts`)
- [ ] Ler, editar e zerar com um contato de teste real. (teste manual)

## Riscos

- Altera dados reais de usuários, sem desfazer.
- Não confirmado com a Blip: que o contexto e o contato fiquem sob a chave do `owner`.

## Pendências

1. A lixeira da extensão oficial também apaga nome e extras. A documentação não descreve como, e o artigo de reset diz que o próprio **Zerar o contexto** apaga o contato, ao contrário do artigo principal. Seguimos o principal (mantém nome e extras) e a lixeira fica de fora até confirmarmos.
2. Remover um extra do contato fica de fora, pelo mesmo motivo.
