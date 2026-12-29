# 006 — Identidade visual Shark Dev

**Status:** approved

## Objetivo

Aplicar o Manual da Marca Shark Dev ao app e à extensão. O painel da extensão começa recolhido para não cobrir o portal.

## Contrato

Sem rota ou mensagem nova.

## Regras

- Cores: azul `#121528` (tons `#1B1C36`, `#2A2B4D`), rosa `#F551B1` (tons `#F56BBC`, `#FAA2D5`), cinza `#E5E6E7`.
- Fonte: `"Cera Pro", Montserrat, system-ui`. A Cera Pro é licenciada e não está no repositório. A Montserrat (OFL) vem do pacote `@fontsource/montserrat` no site e embutida em `extension/font.js`, sem requisição externa nem permissão nova.
- Logo: traçados originais do manual, sem redesenho. No azul, símbolo rosa e texto branco, com pelo menos 113 px de largura e margem livre.
- "Beholder" fica separado do logo.
- Rosa é marca, ação principal e seleção, sempre com texto azul por cima. Erro usa vermelho e a palavra "erro".
- O app segue o tema claro ou escuro do sistema; o cabeçalho e o login são sempre azuis.
- O painel da extensão fica isolado do CSS do portal.
- Na página do roteador, a extensão mostra só um botão redondo com o símbolo da Shark Dev. O clique abre o painel.
- O botão **Minimizar** volta ao ícone sem perder a lista, as marcações nem o andamento.

## Critérios de aceite

- [x] Login, traces, diálogos e listas seguem a paleta nos dois temas. (conferido na demonstração)
- [x] O painel e a janela de confirmação seguem a identidade, e elementos ocultos continuam ocultos. (conferido em prévia)
- [x] Os testes existentes continuam passando.
- [x] Extensão conferida no portal real. (teste manual)
- [x] O painel começa recolhido, abre pelo ícone e minimiza mantendo o estado. (`extension/panel.spec.ts`)

## Riscos

- O CSS do portal ou uma política de segurança dele pode afetar o painel.

## Pendências

1. Arquivos licenciados da Cera Pro e logo oficial em SVG. Até lá, valem a pilha de fontes e os traçados extraídos do PDF.
