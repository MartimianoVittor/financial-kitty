# Financial Kitty

Aplicação web de gestão financeira pessoal, desenvolvida com foco em organização, personalização, privacidade e confiabilidade das informações.

## Sobre o projeto

O Financial Kitty tem como objetivo oferecer uma solução modular para o gerenciamento de finanças pessoais, permitindo acompanhar movimentações financeiras, compromissos, planejamento e indicadores.

O projeto é desenvolvido incrementalmente, com atenção à qualidade de código, à arquitetura de software, aos testes automatizados e às boas práticas de engenharia.

## Estado do desenvolvimento

**Em desenvolvimento — lançamentos e categorias hierárquicas com armazenamento local.**

A estrutura inicial da aplicação, as ferramentas de qualidade, os testes automatizados e a integração contínua estão configurados.

Cadastre receitas e despesas em BRL com uma descrição sugerida ou digitada. A competência é obrigatória. O vencimento e seu fuso são opcionais. A lista é ordenada da competência mais recente para a mais antiga.

Em **Categorias**, cadastre categorias raiz ou filhas que aceitam receitas, despesas ou ambas. Ao registrar um lançamento, você pode escolher uma categoria principal disponível e compatível com o tipo.

Os lançamentos e as categorias ficam no IndexedDB do navegador e reaparecem após recarregar a página no mesmo endereço. Nesta etapa de desenvolvimento, use dados fictícios.

## Funcionalidades planejadas

- Contas a pagar e a receber.
- Edição, reorganização e mesclagem de categorias.
- Dashboard configurável.
- Gráficos e relatórios financeiros.
- Comparação entre períodos.
- Orçamentos, metas e projeções financeiras.
- Transações recorrentes.
- Temas e campos personalizados.
- Módulos configuráveis.
- Sincronização entre dispositivos.
- Backup e restauração.

## Tecnologias utilizadas

| Tecnologia     | Finalidade                                 |
| -------------- | ------------------------------------------ |
| HTML           | Estrutura da interface                     |
| CSS            | Estilização e responsividade               |
| JavaScript     | Comportamento da aplicação                 |
| ES Modules     | Modularização do código                    |
| Vite           | Desenvolvimento e build                    |
| Node.js e npm  | Ambiente de desenvolvimento e dependências |
| ESLint         | Análise estática de código                 |
| Prettier       | Padronização da formatação                 |
| Vitest         | Testes unitários e de integração           |
| Playwright     | Testes de ponta a ponta                    |
| Git e GitHub   | Controle de versão                         |
| GitHub Actions | Integração contínua                        |

## Arquitetura

A primeira versão do fluxo de lançamentos utiliza quatro camadas.

- **Presentation:** interface e interação com o usuário.
- **Application:** coordenação dos casos de uso.
- **Domain:** entidades, conceitos e regras de negócio.
- **Infrastructure:** persistência, sincronização e integrações externas.

Para conhecer as decisões técnicas e a arquitetura-alvo, consulte a [documentação arquitetural](docs/architecture.md).

## Ambiente de desenvolvimento

Versões utilizadas durante a preparação do ambiente:

- Node.js 26.13.1.
- npm 11.20.0.
- Git 2.56.0.

### Instalação

Após obter uma cópia do repositório, acesse o diretório do projeto e execute:

    npm ci

Para instalar os navegadores utilizados nos testes:

    npx playwright install chromium firefox webkit

Consulte a documentação de testes para informações adicionais sobre dependências de sistema no Linux.

### Execução

    npm run dev

Acesse o endereço local apresentado pelo Vite. Também é possível abrir `index.html` pelo Live Server. Cada origem do navegador (protocolo, host e porta) tem sua própria base IndexedDB.

### Build de produção

    npm run build

Para visualizar o build localmente:

    npm run preview

## Qualidade e testes

| Comando                   | Finalidade                               |
| ------------------------- | ---------------------------------------- |
| `npm run lint`            | Analisar o código                        |
| `npm run lint:fix`        | Corrigir problemas automatizáveis        |
| `npm run format`          | Formatar os arquivos                     |
| `npm run format:check`    | Verificar a formatação                   |
| `npm test`                | Executar testes Vitest                   |
| `npm run test:watch`      | Monitorar testes Vitest                  |
| `npm run test:e2e`        | Executar testes Playwright               |
| `npm run test:e2e:ui`     | Abrir a interface de testes E2E          |
| `npm run test:e2e:headed` | Executar testes com navegadores visíveis |
| `npm run test:e2e:report` | Visualizar o relatório E2E               |

O GitHub Actions realiza verificações automatizadas de instalação, formatação, análise estática, testes e build.

As alterações destinadas à ramificação principal passam por Pull Requests e verificações obrigatórias de qualidade.

## Princípios de desenvolvimento

- Simplicidade e clareza.
- Separação de responsabilidades.
- Alta coesão e baixo acoplamento.
- Desenvolvimento incremental.
- Testes automatizados.
- Privacidade e segurança.
- Documentação contínua.

## Segurança e privacidade

Credenciais, dados financeiros reais, backups pessoais e documentação interna não devem ser armazenados no repositório público.

Os testes devem utilizar exclusivamente dados fictícios.

## Documentação

- [Arquitetura de software](docs/architecture.md)
- [Domínio monetário](docs/domain.md)
- [Datas, períodos e prazos](docs/dates.md)
- [Testes e qualidade](docs/testing.md)
- [Histórico de alterações](CHANGELOG.md)
- [Convenções de desenvolvimento](CONTRIBUTING.md)
- [Política de segurança](SECURITY.md)

## Licenciamento

O licenciamento do projeto ainda está em definição.
