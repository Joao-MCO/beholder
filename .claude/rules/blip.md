# Blip (LIME commands)

Todo acesso do servidor à Blip passa por `server/blip.ts` (`blipConfig`), injetado como `BotConnector`.

## Chamada

`POST https://{tenant}.http.msging.net/commands` (sem tenant: `https://http.msging.net/commands`), com a chave do próprio bot no header `Authorization`, timeout de 8 s e sem seguir redirecionamento.

- Resposta com `status` diferente de `success` vira erro 502. O código 67 (nunca salvo) conta como vazio na leitura.
- Builder: buckets `blip_portal:builder_working_configuration` e `builder_published_configuration`.
- Bot em execução: documento `Application` em `lime://<bot>@msging.net/configuration/caller`, para `postmaster@msging.net`.

- Contexto do usuário: `/contexts/{identity}` para `postmaster@builder.msging.net`.
- Contato: `/contacts` para `postmaster@crm.msging.net`.

## Segurança

- Nunca logar `Authorization`, chave, payload ou URL de ingestão.
- A chave é guardada cifrada (`server/crypto.ts`).
