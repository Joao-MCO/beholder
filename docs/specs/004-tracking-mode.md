# 004 — Tracking Mode

**Status:** done

## Objetivo

Ver os TrackEvents de cada bloco na lista de traces, como na extensão oficial, sem abrir o JSON.

## Contrato

Sem rota nova. O resumo do trace passa a trazer `trackings` em cada bloco e no próprio trace: `{ category, action, extras }`.

## Regras

- Os dados vêm de `parsedSettings` das ações `TrackEvent` (formato conferido em traces reais em 29/12/2026).
- Até 20 trackings por bloco, 20 extras por tracking e 200 caracteres por texto.
- O botão **Tracking Mode** mostra os trackings abaixo de cada bloco.
- **Só blocos com tracking** esconde os demais. Traces recebidos antes desta mudança não têm o campo e continuam inteiros.

## Critérios de aceite

- [x] O resumo traz categoria, ação e extras de cada bloco e do trace. (`shared/trace.spec.ts`)
- [x] Limites de quantidade e tamanho são aplicados. (`shared/trace.spec.ts`)
- [x] Na tela, o botão mostra os trackings e o filtro esconde blocos sem eles. (conferido na demonstração)

## Riscos

- Traces antigos, dentro dos 7 dias, não mostram trackings.
