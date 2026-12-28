---
paths:
    - "src/services/**"
    - "src/providers/**"
---

# Blip (LIME commands)

Integração fixa do boilerplate: `src/providers/blip/blip.provider.ts` conversa com o roteador
Blip via LIME. No projeto gerado, o acesso é **sempre** `ProviderFactory.blipProvider()` — nunca
um segundo client com fetch ou axios solto no service.

## Chamada

`POST https://{BLIP_TENANT}.http.msging.net/commands`, header `Authorization` com o token cru
(a classe `Blip` monta no client):

```json
{ "id": "<uuid>", "to": "postmaster@msging.net", "method": "get", "uri": "/resources/<chave>" }
```

-   O envelope de resposta LIME tem `type`, `resource`, `status`, `id`, `from`, `to` e `reason`
    (`{ code, description }`).
-   `runCommand` lança `ExternalApiError` quando o envelope vem com `status === "failure"`
    (spec 012); `success` ou status ausente (ex.: `POST /messages`) são aceitos. Erros HTTP
    (rede, 4xx/5xx) sobem como `AxiosError` cru. Código novo ainda deve tratar `resource` nulo.
-   `method` (`get`/`set`/`merge`/`delete`) e `uri` variam por postmaster (`msging.net`, `crm`,
    `tunnel`, `activecampaign`…). Reuse os métodos existentes da classe `Blip` antes de criar
    URI nova.

## Segurança

-   Nunca logar `Authorization` nem token cru (mascarar, ex.: `Key ab***yz`).
-   `LOG=true` loga URL/body/response de cada comando LIME — útil em dev, NUNCA em produção.
-   Token não é persistido nem cacheado em disco.

## Envs

`BLIP_TENANT`, `BLIP_AUTHORIZATION_TOKEN` e `BLIP_ATTENDANCE_TOKEN` são cobradas em todo `init`
do shark-setup e declaradas em `src/config/environment.ts` — não acesse `process.env` fora dele.

Referência dos métodos e endpoints: `docs/PROVIDERS.md` no repositório do shark-setup.
