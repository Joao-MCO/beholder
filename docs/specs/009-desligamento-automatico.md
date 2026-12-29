# 009 — Desligamento automático do tracing

**Status:** done

## Objetivo

Evitar bot esquecido com tracing ligado, ocupando o banco e sem enviar ao Beholder oficial.

## Contrato

| Rota | Mudança |
| --- | --- |
| `POST /api/tracing` | aceita `hours` opcional ao ativar: 1, 4, 8, 24 ou `0` (sem prazo) |
| `GET /api/tracing` | devolve `expiresAt` (ISO 8601 ou `null`) |
| `GET /api/expire` | rota nova: desliga os bots vencidos. Exige `Bearer CRON_SECRET` |

## Regras

- O prazo é gravado no banco por bot. Ativar de novo renova o prazo. Desativar apaga.
- Gatilho: um agendamento estático do Vercel Schedules chama `/api/expire` a cada 30 minutos. No Hobby o intervalo mínimo é de 15 minutos, com janela de 15, e o time tem 5.000 execuções por período.
- A execução reserva o bot empurrando `expires_at` alguns minutos para a frente, apenas onde já venceu. O prazo só é apagado depois do sucesso, e apenas se ainda for o valor reservado, para não apagar uma reativação feita no meio.
- Falha ou queda no meio mantém o prazo, e a execução seguinte à reserva tenta de novo.
- Usa a mesma desativação da tela, que não sobrescreve um destino trocado por outra pessoa.
- A tela mostra o horário em que o tracing será desligado.

## Critérios de aceite

- [x] O prazo é gravado, renovado e apagado. (`server/expiry.spec.ts`)
- [x] Só uma execução desliga cada bot vencido. (`server/expiry.spec.ts`)
- [x] Falha no Blip mantém o prazo e reativação no meio não perde o novo prazo. (`server/expiry.spec.ts`, `tests/server.test.ts`)
- [x] A rota recusa chamada sem `CRON_SECRET`. (`tests/server.test.ts`)

## Tarefas (cada uma começa pelo teste vermelho)

- [x] Tabela de prazos e gravação na ativação.
- [x] Rota de desligamento com reserva.
- [x] Agendamento na `vercel.json`.
- [x] Escolha do prazo e horário na tela.

## Riscos

- O desligamento pode atrasar até cerca de 45 minutos depois do prazo.
- O Vercel Schedules não foi usado neste projeto. Confirmar no primeiro deploy.
- O desligamento altera a configuração do bot sem ninguém na tela.

## Pendências

1. Qual o prazo padrão? Até a resposta, 8 horas.
2. A ativação pela extensão também recebe prazo? Até a resposta, sim, o padrão.
3. Bots já ativos quando a função entrar ficam sem prazo até a próxima ativação.
