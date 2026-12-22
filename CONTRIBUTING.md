# Convenções de desenvolvimento e contribuição

O Financial Kitty é desenvolvido incrementalmente, com foco em aprendizado, qualidade de código e manutenção. Este documento descreve o fluxo adotado no repositório, sem pressupor disponibilidade de colaboração externa ou conceder direitos adicionais de reutilização do código.

## Antes de desenvolver

Consulte o [README](README.md), a [arquitetura](docs/architecture.md), a [estratégia de testes](docs/testing.md) e a [política de segurança](SECURITY.md).

Utilize uma versão compatível com o ambiente documentado e instale as dependências por meio de `npm ci`. Não modifique manualmente o `package-lock.json`.

## Fluxo de versionamento

A ramificação `main` é protegida. Mudanças devem ser desenvolvidas em ramificações temporárias e integradas mediante Pull Request e aprovação das verificações automatizadas.

Para iniciar uma nova tarefa, quando não houver alterações locais pendentes:

```sh
git switch main
git pull --ff-only origin main
git switch -c feat/example
```

Os nomes de ramificação devem refletir seu objetivo, como `feat/`, `fix/`, `refactor/`, `docs/` e `chore/`, seguidos de uma descrição curta em inglês.

## Convenções de código

- Interface e documentação em português brasileiro; identificadores técnicos em inglês.
- Variáveis e funções em camelCase; classes, quando necessárias, em PascalCase; constantes fixas em UPPER_SNAKE_CASE.
- Arquivos e diretórios técnicos em kebab-case, preservando convenções de nomes de documentos e arquivos de ferramentas.
- ES Modules com importações e exportações explícitas.
- Formatação conforme Prettier e regras de análise estática conforme ESLint.
- Módulos com responsabilidades delimitadas, sem dependências desnecessárias.
- Regras financeiras separadas da interface e da persistência.

## Validação de mudanças

Antes de preparar um commit, execute `npm run check` para verificar formatação, lint, Vitest e build. Para validar alterações de interface ou persistência no navegador, execute também a suíte Playwright.

```sh
npm run check
npm run test:e2e
```

Inclua testes relevantes para novos comportamentos e correções. Evite aumentar a contagem de testes sem ampliar a cobertura significativa. Revise os arquivos alterados antes de prepará-los para o commit.

## Commits e Pull Requests

Prefira mensagens claras em inglês, com um prefixo que identifique a intenção da alteração. Exemplos:

```text
feat: add transaction validation
fix: correct monetary rounding
refactor: simplify transaction calculation
docs: update architecture documentation
chore: update development configuration
```

Um Pull Request deve explicar o objetivo, as mudanças realizadas, as verificações executadas e eventuais limitações ou impactos. Não integre alterações com verificações reprovadas. A estratégia inicial utiliza merge commits, mantendo o histórico das integrações.

Ao concluir uma integração, atualize a `main` local e remova as ramificações temporárias que não forem mais necessárias, sem descartar trabalho pendente.

## Documentação

Atualize a documentação responsável pelo assunto alterado. Registre mudanças relevantes no [CHANGELOG](CHANGELOG.md) e decisões arquiteturais significativas em registros próprios conforme o projeto evoluir.

Não publique logs internos de planejamento, dados pessoais, credenciais ou informações financeiras reais. Dados de testes devem ser fictícios.

## Licenciamento

O licenciamento permanece em definição. A disponibilidade pública do repositório e estas convenções de desenvolvimento não constituem uma licença aberta nem uma autorização adicional de reutilização ou distribuição.
