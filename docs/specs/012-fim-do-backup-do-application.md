# 012 — Fim do backup do documento do Application

**Status:** draft

## Objetivo

Parar de guardar uma cópia cifrada do documento inteiro do bot, que nenhum código lê.

## Contrato

Sem mudança de rota.

## Regras

- A ativação deixa de gravar a versão `application-document` em `tracing_backup`. As `Trace*` originais continuam guardadas.
- A restauração continua trocando só as `Trace*`. Restaurar o documento antigo inteiro poderia desfazer um fluxo publicado depois.
- A falha na conferência depois da gravação continua restaurando o documento lido na própria ativação.

## Critérios de aceite

- [ ] Ativar não grava `application-document`. (`server/tracing.spec.ts`)

## Tarefas (cada uma começa pelo teste vermelho)

- [ ] Remover a gravação.

## Riscos

- Sem a cópia, não há como recuperar o documento antigo por fora do app.

## Pendências

1. Apagar as cópias já gravadas em produção? Até a resposta, ficam. Apagar é irreversível e exige confirmação à parte.
