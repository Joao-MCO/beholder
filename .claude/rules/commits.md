# Commits (Conventional Commits)

commitlint (`@commitlint/config-conventional`) valida a mensagem no hook `commit-msg` e o
commitizen abre o formulário no hook `prepare-commit-msg`. Os hooks só existem depois de
`<PM> run husky:prepare` no projeto gerado.

## Comportamento obrigatório

-   Nunca rodar `git commit` sem confirmação explícita do usuário.
-   Ao terminar uma unidade de trabalho, mostrar a mensagem sugerida e esperar o "sim".
-   Se o usuário ajustar a mensagem, usar a versão aprovada exatamente.
-   `git add` só dos arquivos da mudança. Push só quando pedido.
-   Nenhuma menção a IA, assistente ou ferramenta de geração em commit, PR ou código. Sem trailer
    `Co-Authored-By` de IA.

## Formato

```
type(scope): descrição curta no imperativo
```

-   Descrição em português, imperativo, minúscula, sem ponto final.
-   Corpo opcional, separado por linha em branco, para explicar o porquê.

| Tipo       | Uso                          |
| ---------- | ---------------------------- |
| `feat`     | Nova funcionalidade          |
| `fix`      | Correção de bug              |
| `refactor` | Sem mudança de comportamento |
| `test`     | Testes                       |
| `docs`     | Documentação e specs         |
| `chore`    | Config, dependências, deploy |
| `perf`     | Performance                  |
| `style`    | Formatação                   |

Scopes sugeridos: `sessions`, `messages`, `campaigns`, `providers`, `env`, `openapi`, `specs`,
`deploy`.

Exemplos reais da casa:

```
fix(cv): mudança da url
feat(sessions): fechar sessões em aberto
docs(specs): adiciona spec 001 do endpoint de sessões
```

Um commit por unidade lógica.
