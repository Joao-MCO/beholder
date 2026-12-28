# beholder

Réplica standalone da [extensão Beholder](https://help.blip.ai/hc/pt-br/articles/4474389377687-Extens%C3%A3o-Beholder) da Blip: recebe os traces do bot, guarda por 7 dias e mostra o caminho de cada mensagem pelos blocos.

> O formato do trace foi inferido de clientes antigos e **ainda não foi validado com um bot real**.

## Rodar

```sh
npm install
npm run demo      # dados sintéticos, sem .env; a senha está em dev/demo-data.ts
npm run dev       # usa o .env; sem DATABASE_URL, grava em .pglite/
npm test
npm run build
```

No `npm run dev` o Blip não alcança o `localhost`: não ative o tracing apontando para ele.

## Publicar (Vercel Hobby + Neon Free)

1. Crie o projeto na Vercel a partir deste repositório.
2. Adicione o Neon pelo Marketplace, na região de São Paulo (a mesma das funções, `gru1`), e confirme que `DATABASE_URL` é a conexão com pool.
3. Cadastre no painel da Vercel todas as variáveis de `.env.example` (o `.env` local não vai no deploy). `PUBLIC_BASE_URL` é o domínio de **produção**: URLs de preview exigem login e bloqueiam o Blip.
4. Faça o deploy, entre com `APP_PASSWORD`, cadastre o bot em **Gerenciar bots** e clique em **Ativar tracing**.
5. Republique o fluxo no Builder e envie uma mensagem ao bot de teste.

As tabelas são criadas no primeiro acesso.

## Roteadores

O fluxo roda nos sub-bots, então é neles que o tracing precisa ser ativado.

1. Cadastre o roteador em **Gerenciar bots**.
2. Cadastre cada sub-bot usado, com a chave dele, escolhendo o roteador no formulário. Os identificadores que o roteador conhece aparecem como sugestão, quando existirem.
3. Selecione o roteador, marque os sub-bots e clique em **Ativar marcados**.
4. Republique o fluxo de cada sub-bot no Builder. Recarregue antes a guia do Builder que já estiver aberta.

Ativar grava `TraceTargetType`, `TraceMode`, `TraceTarget` e `TraceCacheMode`, e tira os traces do bot da extensão oficial até você desativar. Cada sub-bot pertence a um roteador por vez. A visão do roteador mostra tudo o que os sub-bots vinculados enviam, inclusive conversas vindas de outros roteadores que usem o mesmo sub-bot.

## Validar o protocolo (fase 0)

Com o primeiro trace real, abra **JSON bruto** e compare com `shared/trace.ts` e `server/traces.ts`. Confira também o tamanho do payload (limite de 4,5 MB) e se os blocos, tempos, erros e ações aparecem certos. O arquivo tem dados pessoais: não o coloque no repositório sem anonimizar.

## Observações

- O app é protegido por `APP_PASSWORD`. Trocar a senha encerra as sessões abertas.
- Cada bot tem a própria URL de ingestão, assinada com `TRACE_INGEST_SECRET`; quem acessa o Builder do bot consegue vê-la.
- A chave de cada bot é cifrada com `CREDENTIALS_ENCRYPTION_KEY` (64 caracteres hexadecimais). Se ela mudar, os bots precisam ser cadastrados de novo.
- Antes de trocar `PUBLIC_BASE_URL` ou `TRACE_INGEST_SECRET`, desative o tracing.
- A limpeza roda uma vez por dia. Acima de 800 MB, os dias mais antigos são apagados antes dos 7 dias.
- O plano Hobby da Vercel é restrito a uso não comercial.

## Ainda não feito

Edição de contato e variáveis, zerar contexto e Tracking Mode.
