# 011 — Exportar um trace

**Status:** draft

## Objetivo

Anexar um trace a um chamado sem copiar o JSON à mão.

## Contrato

Sem rota nova. O arquivo é montado no navegador a partir de `GET /api/trace`.

## Regras

- O detalhe do trace ganha o botão **Exportar**, que baixa um arquivo JSON.
- A identidade do usuário é trocada por `usuario@<canal>` em todo o arquivo, inclusive onde a parte antes do `@` aparece sozinha, que no WhatsApp costuma ser o telefone.
- Antes de baixar, a tela avisa que as mensagens e variáveis podem ter dados pessoais.
- O arquivo não leva chave, URL de ingestão nem o valor de `TraceTarget`.
- Não há link público de compartilhamento.

## Critérios de aceite

- [ ] A identidade é substituída inclusive dentro de textos. (`src/exportTrace.spec.ts`)
- [ ] URL de ingestão não aparece no arquivo. (`src/exportTrace.spec.ts`)

## Tarefas (cada uma começa pelo teste vermelho)

- [ ] Montagem e limpeza do arquivo.
- [ ] Botão e aviso na tela.

## Riscos

- Nome, telefone ou documento escritos em mensagens continuam no arquivo.

## Pendências

1. É preciso mascarar mais campos? Até a resposta, só a identidade, com o aviso na tela.
