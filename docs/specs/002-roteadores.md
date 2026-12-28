# 002 — Tracing de roteadores

**Status:** approved

## Objetivo

Ao escolher um roteador, listar os sub-bots, ligar o tracing nos escolhidos de uma vez e ver os traces reunidos.

## O que se sabe

Sondagem com a chave do `sharkdevroteador2`, só com leitura:

- A configuração do Builder do roteador não tem fluxo nem lista de sub-bots, e ativar o tracing nele não produziu traces.
- O bucket `bbd-router-context-v1` lista os serviços (identificador, nome e qual é o principal). Não traz as chaves. Não sabemos quem o grava nem quando é atualizado.
- A lista tem 53 serviços, incluindo bots de produção e playgrounds de outras pessoas.
- Os dois clientes antigos do Beholder obtêm a chave de cada sub-bot com a sessão ou o token do portal.

## Contrato

Depende da decisão pendente sobre as chaves.

## Regras

- A ativação age nos sub-bots escolhidos, nunca no roteador. Nenhum vem marcado por padrão.
- Cada sub-bot mantém a própria URL de ingestão e o próprio backup.
- A visão do roteador reúne os traces dos sub-bots, com filtro por bot.
- Ativar e desativar em lote mostram o resultado de cada sub-bot; uma falha não esconde as outras.
- Excluir um roteador com sub-bots ativos é recusado.

## Critérios de aceite

- [ ] Ativar três sub-bots grava a configuração dos três e não toca nos demais.
- [ ] Falha em um sub-bot não impede os outros e aparece no resultado.
- [ ] A visão do roteador mostra de qual sub-bot é cada trace.
- [ ] Desativar restaura o destino anterior de cada um.

## Tarefas

Caminho escolhido: **A**, plugin no portal. O restante é detalhado depois do diagnóstico.

- [ ] Diagnóstico `/plugin-check.html`: o portal entrega os sub-bots e as chaves? (`src/portal.spec.ts`)
- [ ] Receber um trace real de um único sub-bot.

## Pendências

1. **Chaves dos sub-bots.**
   - **A. Plugin no portal Blip:** usa a sessão do usuário para obter as chaves. É o único caminho conhecido para ser automático como na Blip. Exige validar se o portal ainda entrega a chave e trocar o login por algo que funcione dentro do portal.
   - **B. App atual:** cadastrar cada sub-bot uma vez e depois ativar em lote.
2. **Publicação:** confirmar no teste se é preciso republicar o fluxo de cada sub-bot.
3. **`bbd-router-context-v1`:** quem grava esse bucket?
