# beholder

Réplica standalone da [extensão Beholder](https://help.blip.ai/hc/pt-br/articles/4474389377687-Extens%C3%A3o-Beholder) da Blip: recebe os traces do bot, guarda por 7 dias e mostra o caminho de cada mensagem pelos blocos.

> O formato do trace foi inferido de clientes antigos; `shared/trace.ts` o lê de forma tolerante.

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
4. Faça o deploy, entre com `APP_PASSWORD`, cadastre o bot em **Gerenciar bots** e ligue a chave de tracing. Em um roteador, use o botão **Ativação**. O tracing desliga sozinho depois do prazo escolhido (8 horas por padrão).
5. Envie uma mensagem ao bot de teste. Não é preciso publicar o fluxo.

As tabelas são criadas no primeiro acesso.

## Roteadores

O fluxo roda nos sub-bots, então é neles que o tracing precisa ser ativado.

1. Cadastre o roteador em **Gerenciar bots**.
2. Instale a extensão: em `chrome://extensions`, ligue o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e escolha a pasta `extension/`. A URL do app fica em `extension/background.js` e em `host_permissions` no `extension/manifest.json`.
3. Entre no app no mesmo Chrome e abra a página do roteador no portal da Blip.
4. Na página do roteador no portal, clique no ícone da Shark Dev, depois em **Listar sub-bots**, marque os que quiser (ou **Marcar todos**) e clique em **Ativar marcados**. A extensão abre uma janela própria para você confirmar os bots, indicando os que já estão cadastrados e serão atualizados; só depois obtém a chave de cada um no portal, cadastra no app e ativa.

Depois de atualizar o código de `extension/`, recarregue a extensão em `chrome://extensions` e a guia do portal.

Não é preciso publicar o fluxo: a ativação atualiza as variáveis `Trace*` também na configuração em execução do bot, sem mexer no restante. Recarregue a guia do Builder que já estiver aberta, para ela não regravar os valores antigos.

A extensão depende de comportamento interno do portal, que pode mudar. Como alternativa, cadastre cada sub-bot em **Gerenciar bots**, com a chave dele, escolhendo o roteador.

O app lista só roteadores e bots avulsos; os sub-bots ficam dentro do roteador, onde também dá para desativar em lote. Em **Gerenciar bots** eles aparecem agrupados sob o roteador, para editar ou excluir.

Para excluir um bot, desative o tracing antes. Se o Blip não responder por ele (bot removido, chave revogada), a tela oferece **Excluir mesmo assim**.

Ativar grava `TraceTargetType`, `TraceMode`, `TraceTarget` e `TraceCacheMode`, e tira os traces do bot da extensão oficial até você desativar. Cada sub-bot pertence a um roteador por vez. A visão do roteador mostra tudo o que os sub-bots vinculados enviam, inclusive conversas vindas de outros roteadores que usem o mesmo sub-bot.

## Conferir o formato do trace

Diante de um trace que apareça incompleto, abra **JSON bruto** e compare com `shared/trace.ts` e `server/traces.ts`. Confira também o tamanho do payload (limite de 4,5 MB) e se os blocos, tempos, erros e ações aparecem certos. O arquivo tem dados pessoais: não o coloque no repositório sem anonimizar.

## Observações

- O app é protegido por `APP_PASSWORD`. Trocar a senha encerra as sessões abertas.
- Cada bot tem a própria URL de ingestão, assinada com `TRACE_INGEST_SECRET`; quem acessa o Builder do bot consegue vê-la.
- A chave de cada bot é cifrada com `CREDENTIALS_ENCRYPTION_KEY` (64 caracteres hexadecimais). Se ela mudar, os bots precisam ser cadastrados de novo.
- Antes de trocar `PUBLIC_BASE_URL` ou `TRACE_INGEST_SECRET`, desative o tracing.
- A limpeza roda uma vez por dia. Acima de 800 MB, os dias mais antigos são apagados antes dos 7 dias.
- O plano Hobby da Vercel é restrito a uso não comercial.

## Usuário e trackings

- **Tracking Mode**, nos filtros, mostra categoria, ação e extras dos TrackEvents abaixo de cada bloco.
- Clicar no identificador do usuário abre as variáveis de contexto e o contato, para criar, editar, apagar ou **Zerar contexto** (só as variáveis). As alterações valem no bot real e não têm desfazer.
- Os dados são lidos com a chave do bot dono do trace (`owner`), que em sub-bots costuma ser o roteador; o dono precisa estar cadastrado.

## Ainda não feito

Apagar também o nome e os extras do usuário (a lixeira da extensão oficial) e remover um extra do contato.
