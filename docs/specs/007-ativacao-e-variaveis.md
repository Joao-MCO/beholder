# 007 — Organização da ativação e das variáveis

**Status:** approved

## Objetivo

Organizar no site a ativação dos bots e os dados do usuário como no Beholder da Blip. Referência: o painel "Lista de bots" visto no portal e a tela "User" mostrada no [artigo de ajuda](https://help.blip.ai/hc/en-us/articles/4474389377687).

## Contrato

Sem rota nova. Usa `tracing` e `contact` como estão.

## Regras

### Ativação

- No roteador, o botão **Ativação** mostra quantos sub-bots estão ativos e abre um painel lateral "Lista de bots".
- Cada sub-bot tem uma chave e o estado (consultando, ativo, parcial, inativo, falhou). Parcial e falhou mostram **Ativar** e **Desativar**.
- Todo pedido de ativação pede confirmação. **Desativar todos** também.
- **Ativar todos** envia os que não estão ativos; **Desativar todos**, os ativos, parciais e com falha.
- Bot sem roteador usa a mesma chave. O próprio roteador nunca é ativado: só aparece **Desativar**.
- Se a consulta falhar, os bots sem resultado aparecem como "falhou". Se o pedido falhar por inteiro, o estado é consultado de novo.

### Dados do usuário

- Lista à esquerda com **Contato** e as variáveis, com "Buscar ou criar variável". À direita, o item selecionado.
- O valor é mostrado para leitura (JSON indentado), com **Copiar**, **Editar** e **Apagar**. Copiar e editar usam o valor original.
- Valem as regras de confirmação e releitura da spec 005.

## Critérios de aceite

- [x] O estado e os alvos de "todos" seguem as regras. (`src/activation.spec.ts`)
- [x] A busca, a seleção e a formatação das variáveis seguem as regras. (`src/variables.spec.ts`)
- [x] Os fluxos de ativação e de dados do usuário funcionam na demonstração, nos dois temas e em tela estreita. (conferido na demonstração)

## Riscos

- A imagem da tela "User" na ajuda pode estar desatualizada.

## Pendências

Nenhuma.
