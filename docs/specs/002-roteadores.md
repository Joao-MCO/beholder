# 002 — Tracing de roteadores

**Status:** done

## Objetivo

Na página de um roteador no portal da Blip, escolher sub-bots em uma lista que vem sozinha, ativar o tracing deles sem digitar chaves e ver os traces reunidos no Beholder.

## O que se sabe

- O fluxo roda nos sub-bots: no teste, a resposta a um "Oi" no roteador veio do `formprd`. Ativar só o roteador não produz traces.
- A extensão oficial mostra por mensagem `owner`, `user` (identidade de túnel), `input`, `states`, ações de entrada e saída também no nível do trace, `warning` e `error`. O trace real recebido pelo nosso app tem o mesmo formato, e traz também `afterStateChangedActions` e `localCustomActions` nos blocos (vazios nesse teste).
- Gravar só a configuração do Builder exige publicar o fluxo; a ativação atual grava também a do bot em execução (ver **Ativação sem publicar**).
- O portal recusa registro de plugin pelas configurações avançadas. O acesso é por uma extensão do Chrome que usa a conexão do próprio portal.
- `get lime://<roteador>@msging.net/configuration/caller` devolve os sub-bots (`identity`, `shortName`, `longName`, `tenantId`), sem chaves.
- `get /applications/<bot>@msging.net` para `postmaster@portal.blip.ai` devolve `accessKey`. A chave de comandos é `Key base64(shortName:atob(accessKey))`.
- Teste em `sharkdevroteador2`: 54 sub-bots, 47 com `accessKey`, 7 sem acesso (motivo não investigado). Só a chave do primeiro sub-bot com acesso foi testada, e funcionou.

## Fluxo

1. O usuário entra no app Beholder, cadastra o roteador uma vez e abre a página dele no portal.
2. A extensão lista os sub-bots pelo nome completo, com nenhum marcado. Nenhuma chave é buscada para montar a lista.
3. O usuário marca os sub-bots e clica em **Ativar**.
4. Para cada marcado, a extensão busca a `accessKey`, cadastra o sub-bot no app vinculado ao roteador e ativa o tracing.
5. A extensão mostra o resultado de cada um. Os traces e a desativação ficam no app, como já é hoje.

## Contrato

Sem rota nova. A extensão usa as que existem, com a sessão do app:

- `POST bots` com `routerId`; resposta 409 (bot já cadastrado) leva a `PUT bots?bot=<id>` com os mesmos dados.
- `POST tracing?router=<id>` com `{ enabled: true, bots }`.
- `GET tracing?router=<id>`, `GET traces?router=<id>[&bot=<id>]`, `GET bots?suggest=<id>` seguem como estão.
- `POST tracing?bot=<id>` com `enabled: true` em um roteador: 409.

## Regras

- Só os sub-bots marcados têm a chave buscada e enviada. O app guarda a chave cifrada, como a dos demais bots.
- A chave nunca aparece na tela nem em log, e só é enviada à URL do app, fixa no código da extensão.
- O processo de fundo da extensão recusa mensagens fora do formato esperado ou de origem que não seja o portal.
- O tenant de cada sub-bot vem do próprio sub-bot, não do endereço da página.
- Ativação e desativação vão em lotes de 5.
- A extensão sempre pede confirmação e avisa quantos marcados parecem ser de produção (spec 003).
- Cada sub-bot pertence a um roteador por vez, e não há roteador dentro de roteador.
- A visão do roteador mostra todos os traces dos sub-bots vinculados, inclusive conversas que chegaram a eles por outro roteador.
- A origem do trace vem da URL de ingestão; o roteador vem do vínculo no cadastro.
- A ativação age nos sub-bots escolhidos, nunca no roteador.
- O painel da extensão aparece só na página de serviços do roteador.
- Um redirecionamento entre sub-bots aparece como "Redirecionamento: origem → destino"; o conteúdo original fica no JSON.
- O app lista só roteadores e bots avulsos. Os sub-bots aparecem dentro do roteador, no painel de ativação (spec 007).
- Em **Gerenciar bots**, os sub-bots podem ser editados e excluídos, agrupados por roteador e recolhidos.
- A ativação salva os originais, grava o Builder e só então altera o bot em execução. Se o Builder falhar, o bot em execução não é tocado. Se a última etapa falhar, o estado aparece como "parcial"; repetir ou desativar resolve.
- A visão do roteador ordena os traces de todos os sub-bots juntos e mostra o nome de cada um.
- Ativar e desativar em lote mostram o resultado de cada sub-bot; uma falha não esconde as outras.
- Excluir um roteador com sub-bots ativos é recusado.
- A sessão do app não é afrouxada para atender a extensão: o cookie continua `HttpOnly; SameSite=Strict`, sem CORS.

## Critérios de aceite

- [x] Ativar três sub-bots grava a configuração dos três e não toca nos demais. (`server/router.spec.ts`)
- [x] Falha em um sub-bot não impede os outros e aparece no resultado. (`server/router.spec.ts`)
- [x] A visão do roteador mostra de qual sub-bot é cada trace. (`server/router.spec.ts`)
- [x] Desativar restaura o destino anterior de cada um. (`server/router.spec.ts`)
- [x] Trace com `warning` ou ação no nível do trace aparece na tela. (`server/router.spec.ts`)
- [x] Um sub-bot marcado é cadastrado no roteador e ativado sem digitar chave. (`extension/lib.spec.ts`)
- [x] Sub-bot já cadastrado é atualizado, sem erro. (`extension/lib.spec.ts`)
- [x] Sub-bot sem `accessKey` aparece como "sem acesso" e não impede os outros. (`extension/lib.spec.ts`)
- [x] Nenhuma chave é buscada para sub-bot não marcado. (`extension/lib.spec.ts`)
- [x] Marcar todos ativa em lotes de 5, na extensão e no servidor. (`extension/lib.spec.ts`, `server/router.spec.ts`)
- [x] Sem sessão no app, a extensão pede o login e não busca chaves. (`extension/lib.spec.ts`)
- [x] Mensagem fora do formato é recusada pelo processo de fundo. (`extension/lib.spec.ts`)
- [x] Ações de `afterStateChangedActions` e `localCustomActions` aparecem no bloco e sinalizam erro e aviso. (`shared/trace.spec.ts`)
- [x] O painel da extensão só aparece na página do roteador. (`extension/lib.spec.ts`)
- [x] O título de um redirecionamento mostra origem e destino. (`shared/trace.spec.ts`)
- [x] Os sub-bots não aparecem na lista de bots do app. (`src/botList.spec.ts`)
- [x] Sub-bots aparecem agrupados por roteador na tela de gerenciamento, com edição e exclusão. (`src/botList.spec.ts`)
- [x] Falha ao gravar no Builder não altera o bot em execução. (`server/tracing.spec.ts`)
- [x] Uma mensagem de teste gera um trace real visível no app. (teste manual em homologação)

## Tarefas

Em ordem. Cada uma começa pelo teste vermelho em `extension/lib.spec.ts`.

- [x] Provar que a extensão chama o app com a sessão do usuário (teste: sem sessão, pede o login). Se o processo de fundo não enviar o cookie, a chamada passa a sair de um script na aba do app.
- [x] Fatia mínima: importar **um** sub-bot, ativar, enviar uma mensagem e ver o trace (teste: cadastra e ativa o marcado). Conferir o formato do trace e se é preciso republicar o fluxo.
- [x] Lista completa com marcação, **Marcar todos**, lotes, confirmação de `PRD` e resultado por sub-bot (testes: não marcado, sem acesso, já cadastrado).
- [x] Trocar o nome e o botão de teste da extensão pelos definitivos; documentar a instalação no README.

Já feitas: vínculo de sub-bots a um roteador, ativação e desativação em lote, visão reunida com filtro por bot, exibição de `warning` e ações do trace, remoção do diagnóstico do plugin.

## Ativação sem publicar

### O que se sabe

- O bot em execução lê `settings.flow.configuration` do documento `Application`, obtido com a chave do próprio bot: `get lime://<bot>@msging.net/configuration/caller` para `postmaster@msging.net`, item `Application`.
- A primeira versão da ativação gravava só os buckets `builder_working_configuration` e `builder_published_configuration`, que o bot em execução não lê. Por isso os traces só chegaram depois de publicar.
- O Beholder oficial, ao ativar, não pede publicação. No bot em que foi acionado, o rascunho e o `Application` passaram a apontar para ele, e o bucket publicado não mudou.
- Gravação verificada em `devfia`: `set lime://<owner>/configuration?caller=<bot>@msging.net` para `postmaster@msging.net`, tipo `application/json`, com `Template` e `Application`. Retirar só as variáveis `Trace*` foi aplicado sem mudar os outros itens, e o original voltou idêntico.

### Regras

- Ativar e desativar também atualizam as quatro variáveis `Trace*` do `Application`, sem alterar nenhum outro campo dele e sem publicar o fluxo.
- O `Application` original é salvo, cifrado, antes da primeira gravação. Se a leitura ou o salvamento falhar, nada é gravado. Desativar devolve só as variáveis `Trace*`, para não desfazer publicações posteriores.
- Depois de gravar, o app lê o documento de novo. Se algo além das variáveis `Trace*` tiver mudado, restaura o original e informa a falha.
- O estado "Tracing ativo" passa a refletir o `Application`, que é o que o bot usa.

### Critérios de aceite

- [x] Ativar muda só as variáveis `Trace*` do `Application`. (`server/tracing.spec.ts`)
- [x] Desativar devolve o destino anterior no `Application`. (`server/tracing.spec.ts`)
- [x] Diferença inesperada depois da gravação restaura o original. (`server/tracing.spec.ts`)
- [x] O estado mostrado segue o `Application`. (`server/tracing.spec.ts`)
- [x] Um trace chega sem publicar o fluxo, e o bot continua respondendo. (teste manual em 29/12/2026, com `identificacaoprd1`, `formprd` e `principalsharkdevprd`)

### Tarefas

- [x] Verificar o comando de gravação em um único bot DEV, com o original salvo antes.
- [x] Implementar pelos critérios acima, na ordem.

## Fora do escopo

Tracking Mode (spec 004), contato e contexto (spec 005), filtrar por usuário com um clique e publicar a extensão na Chrome Web Store ficam para specs próprias.

## Riscos

- A solução depende de comportamento interno do portal, que pode mudar sem aviso. O cadastro manual continua como alternativa.
- Falta confirmar se a Blip permite esse uso.
- O app passa a guardar chaves que dão acesso aos sub-bots escolhidos, inclusive de produção.
- Cada bot tem um só destino de trace: enquanto ativo aqui, ele não envia ao Beholder oficial.

## Pendências

1. Algum sub-bot atende mais de um roteador que precisa ser acompanhado? Até a resposta, vale um roteador por sub-bot.
2. Quem grava o `bbd-router-context-v1`? Até saber, ele só alimenta sugestões.
