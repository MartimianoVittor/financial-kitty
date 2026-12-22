# Testes e qualidade

## Objetivo

As verificações automatizadas ajudam a detectar regressões, proteger as regras financeiras e manter a aplicação consistente em diferentes ambientes. A estratégia combina análise estática, formatação, testes unitários, integração e testes de ponta a ponta.

## Ferramentas

| Ferramenta     | Finalidade                                       |
| -------------- | ------------------------------------------------ |
| ESLint         | Análise estática do JavaScript                   |
| Prettier       | Verificação e padronização da formatação         |
| Vitest         | Testes unitários e de integração                 |
| Playwright     | Testes de ponta a ponta em navegadores           |
| Vite           | Verificação da geração do build                  |
| GitHub Actions | Execução das verificações em integração contínua |

## Organização dos testes

```text
tests/
├── unit/
│   ├── application/
│   │   ├── categories/
│   │   │   └── category-use-cases.test.js
│   │   └── transactions/
│   │       ├── create-local-transaction.test.js
│   │       └── transaction-use-cases.test.js
│   ├── domain/
│   │   ├── categories/
│   │   │   └── category.test.js
│   │   ├── dates/
│   │   │   ├── calendar-date.test.js
│   │   │   └── reference-date.test.js
│   │   ├── money/
│   │   │   └── money.test.js
│   │   └── transactions/
│   │       ├── due-status.test.js
│   │       ├── transaction-draft.test.js
│   │       └── transaction.test.js
│   └── environment.test.js
└── e2e/
    ├── app.spec.js
    ├── category-persistence.spec.js
    └── transaction-persistence.spec.js
```

O Vitest utiliza o ambiente Node.js e importações explícitas das funções de teste. Sua configuração reconhece arquivos `*.test.js` em `tests/unit/` e `tests/integration/`. O diretório de integração será criado quando houver casos de teste reais.

O Playwright reconhece arquivos `*.spec.js` em `tests/e2e/`, isolados dos testes executados pelo Vitest.

## Preparação

Execute na raiz do projeto:

```sh
npm ci
npx playwright install chromium firefox webkit
```

Em sistemas Linux compatíveis, as dependências de sistema podem ser instaladas com:

```sh
npx playwright install --with-deps chromium firefox webkit
```

## Comandos

| Comando                      | Finalidade                                 |
| ---------------------------- | ------------------------------------------ |
| `npm run check`              | Verificar formatação, lint, Vitest e build |
| `npm run lint`               | Analisar o código                          |
| `npm run lint:fix`           | Corrigir problemas automatizáveis          |
| `npm run format`             | Aplicar a formatação                       |
| `npm run format:check`       | Verificar a formatação                     |
| `npm test`                   | Executar Vitest uma vez                    |
| `npm run test:watch`         | Executar Vitest em modo de observação      |
| `npm run test:e2e`           | Executar os testes de navegador            |
| `npm run test:e2e -- --list` | Listar os casos descobertos                |
| `npm run test:e2e:ui`        | Abrir a interface interativa do Playwright |
| `npm run test:e2e:headed`    | Executar com navegadores visíveis          |
| `npm run test:e2e:report`    | Abrir o relatório HTML                     |
| `npm run build`              | Gerar os arquivos de produção              |
| `npm run preview`            | Visualizar localmente o build gerado       |

Durante um ajuste, use `npm test -- tests/unit/domain/categories/category-merge.test.js` para rodar apenas os casos de mesclagem. Para verificar um fluxo na interface em um navegador, use `npm run test:e2e -- --project=chromium`. A suíte completa de navegador roda com `npm run test:e2e` nos cinco perfis.

## Testes existentes

- Vitest cobre criação, comparação, soma, subtração, parsing e arredondamento monetário, incluindo erros, limites e imutabilidade. O teste aritmético de diagnóstico do ambiente continua presente. [Domínio monetário](domain.md)
- A suíte do domínio também cobre datas de calendário, ordenação, limites de períodos, data de referência por fuso e situação de prazo. Os testes de fuso usam instantes fixos para verificar a virada do dia entre localidades. [Datas, períodos e prazos](dates.md)
- Vitest também cobre a validação de transações, a criação de IDs locais e os casos de uso de cadastro e ordenação.
- Os testes de categorias verificam unicidade de nomes, hierarquia, compatibilidade, disponibilidade herdada e os casos de uso de cadastro e listagem.
- Os testes de mesclagem em `category-merge.test.js` cobrem a prévia, conflitos de destino, preservação de vínculos e rejeição de confirmação desatualizada.
- Playwright cobre carregamento da página, cadastro com descrição sugerida ou digitada, rejeição de valores com precisão excessiva e persistência após recarregar. Os testes de repositório verificam reabertura do IndexedDB, IDs duplicados e inserções concorrentes de um mesmo ID.
- Playwright também verifica a migração da base da versão 1 para a 2, a concorrência no cadastro de nomes equivalentes, o cadastro de categorias na interface e a classificação opcional de lançamentos. O repositório de lançamentos exercita a rejeição de vínculos inválidos e a preservação de uma classificação existente após a desativação da superior.

| Projeto Playwright | Perfil            |
| ------------------ | ----------------- |
| chromium           | Desktop Chrome    |
| firefox            | Desktop Firefox   |
| webkit             | Desktop Safari    |
| mobile-chrome      | Pixel 5 emulado   |
| mobile-safari      | iPhone 12 emulado |

O Playwright inicia automaticamente o servidor de desenvolvimento em `127.0.0.1:4173`, sem reutilizar servidores existentes. Encerre qualquer preview que esteja utilizando essa porta antes dos testes E2E. A emulação móvel não substitui testes em aparelhos físicos.

O build de produção é verificado separadamente. Os testes E2E atuais não executam diretamente os arquivos em `dist/`.

## Estratégia de evolução

| Nível      | Foco planejado                                                       |
| ---------- | -------------------------------------------------------------------- |
| Unitário   | Cálculos monetários, datas, invariantes e regras de negócio isoladas |
| Integração | Interação entre módulos, armazenamento e casos de uso                |
| E2E        | Navegação, formulários e fluxos completos do usuário                 |

Será utilizada uma estratégia híbrida de TDD, especialmente para regras críticas: escrever um teste que falhe pelo motivo esperado, implementar a solução mínima e refatorar mantendo o comportamento verificado. Cada teste deve ter objetivo claro, dados controlados e asserções significativas.

Os testes de IndexedDB já rodam nos navegadores do Playwright. A cobertura poderá incluir a execução do build de produção, PWA, uso offline, sincronização e aparelhos físicos conforme essas etapas avancem.

## Integração contínua

O workflow `.github/workflows/ci.yml` executa o job `Code Quality and Tests` em Pull Requests destinados à `main`, pushes na `main` e execuções manuais.

O job instala as dependências com `npm ci`, verifica formatação e análise estática, executa Vitest, gera o build, instala os navegadores e executa Playwright. Não há publicação automática em produção.

## Diagnóstico e privacidade

Quando o passo de testes de ponta a ponta falha no GitHub Actions, a execução disponibiliza o artefato `playwright-failure-<tentativa>` em **Artifacts** durante sete dias. Ele contém o relatório HTML de `playwright-report/` e os traces e capturas disponíveis em `test-results/`. Abra `playwright-report/index.html` após extrair o artefato.

O Playwright gera relatórios HTML e preserva traces e capturas em caso de falha. Esses arquivos não devem ser versionados. Não inclua dados financeiros reais, tokens, credenciais ou estados de autenticação nos testes. Use exclusivamente dados fictícios e ambientes de teste separados dos ambientes de produção.

Veja [Contribuição](../CONTRIBUTING.md) e [Segurança](../SECURITY.md).
