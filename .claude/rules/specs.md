# Specs

Toda funcionalidade nasce de uma spec em `docs/specs/`. A spec é o contrato entre a demanda e o
código: o que entra, o que sai, o que dá erro e como provar que funciona.

## Regras

-   Nome: `NNN-kebab-case.md`, numeração sequencial (`001-`, `002-`).
-   Seções: Objetivo, Contrato, Regras, Critérios de aceite, Riscos e Pendências.
-   Status no topo: `draft` → `approved` → `done`. Só implementar spec `approved` (o usuário aprova).
-   Critério de aceite tem que ser testável e apontar para o teste que o cobre.
-   Tarefas em ordem TDD: cada tarefa diz qual teste nasce vermelho primeiro.
-   Dúvida de negócio não vira suposição no código: vai para **Pendências** da spec; até ser
    respondida, a implementação adota um comportamento explícito e documentado na própria
    Pendência.

## Durante a implementação

-   Ler a spec inteira antes de começar.
-   Ao concluir uma tarefa, marcar `[x]` nela e nos critérios de aceite que ela cobre.
-   Mudou o comportamento combinado? Atualizar a spec no mesmo commit e avisar o usuário.
-   Pendência resolvida: mover a decisão para a seção correspondente (Contrato/Regras).
