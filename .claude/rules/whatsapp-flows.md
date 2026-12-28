---
paths:
    - "src/http/routes/*flows*"
    - "src/services/*flows*"
    - "src/providers/blip-flows/**"
---

# WhatsApp Flows (callback do provider opt-in `blip-flows`)

Rota `POST /api/flows` (e `/api/flows/:environment`, pública por isenção no
`basic-auth.middleware.ts`) → `startFlows` (`src/services/flows.service.ts`) → classe `Flows`.
Referência oficial: Meta, "Implementing Endpoints for Flows".

## Credenciais

A chave privada não vive em código: `startFlows` a lê de `config/environment.ts` via `env`:

- prod: `FLOWS_PRIVATE_KEY` + `FLOWS_PASSPHRASE` — cobradas no `init`, obrigatórias.
- homolog: `FLOWS_PRIVATE_KEY_HOMOLOG` + `FLOWS_PASSPHRASE_HOMOLOG` — opcionais; sem elas
  o callback homolog responde com o erro de chave vazia.
- PEM com `\n` escapado, entrando pelo `.env` (nada sensível versionado).
- O erro de chave vazia cita a env `FLOWS_PRIVATE_KEY` (ou `FLOWS_PRIVATE_KEY_HOMOLOG`).

## Criptografia (protocolo Meta)

Request do WhatsApp: `{ "encrypted_flow_data", "encrypted_aes_key", "initial_vector" }` em base64
(`decryptPayload`/`encryptPayload` da classe `Flows`):

1. `encrypted_aes_key` decriptada com a chave privada RSA: `RSA_PKCS1_OAEP_PADDING`,
   `oaepHash: "sha256"`.
2. `encrypted_flow_data` decriptada com `aes-128-gcm`, IV = `initial_vector`; os **últimos 16
   bytes** são a auth tag.
3. Resposta: JSON encriptado com a **mesma** chave AES e o IV com **todos os bytes invertidos**
   (`~byte`), concatenando `update + final + authTag`, em base64.
4. Falha ao decriptar a chave AES ou o payload → `AppError` **421** (faz o WhatsApp rebuscar a
   chave pública). Sem tela `ERROR` nesse caso: sem chave AES não há como encriptar.

## Actions e telas

- `ping` → `{ screen: "", data: { status: "active" } }` (vai no mesmo envelope encriptado).
- `data_exchange` → `resolveScreen(input.screen)` — telas de negócio ficam em
  `flows.provider.screens.ts`; toda tela devolve `{ screen, data }`.
- `flow_token` chega como string; parse com `JSON.parse` dentro de `try` — qualquer falha vira
  tela `ERROR`.
- Falha de negócio **depois** da decriptação (token inválido, recurso não encontrado…) responde
  tela `ERROR` encriptada com HTTP 200; o motivo vai para o log, nunca para `data`.

## ⚠️ Modo teste

Header `testing` (qualquer valor truthy) em `/api/flows` **pula a criptografia**: entra e sai
JSON puro. Só funciona com `NODE_ENV=development` + `FLOWS_TESTING_ENABLED=true`; fora disso
responde `403` (specs 002 e 008).

## Logs e privacidade

- Nem o service nem o provider logam payload, request decriptado ou resposta (spec 003); o
  `ERROR_SCREEN` loga só o erro. Mantenha assim — dados do contato não vão para log.
- Nunca logar chave privada, passphrase ou token.

## Tempo de resposta

O WhatsApp aborta o request após ~10 s. Telas não podem encadear chamadas Blip lentas; download
de mídia/imagens em paralelo com timeout por item.
