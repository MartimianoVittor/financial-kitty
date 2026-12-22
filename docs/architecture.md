# Arquitetura

## Objetivo

O Financial Kitty é projetado como uma aplicação web modular de gestão financeira pessoal. A arquitetura busca separar regras de negócio, casos de uso, interface e mecanismos de armazenamento, permitindo evolução incremental e testes independentes.

## Estado atual

A implementação atual usa IndexedDB para armazenar receitas, despesas e categorias hierárquicas. O gerenciamento local inclui ativação, reorganização, lixeira, restauração e mesclagem de categorias. Cada lançamento pode ter sua categoria principal alterada no histórico. O domínio cobre operações monetárias em BRL, datas, períodos e situações de prazo. A arquitetura planejada inclui autenticação, sincronização e instalação como PWA.

Tecnologias em uso: HTML, CSS, JavaScript com ES Modules, Vite, Node.js e npm para desenvolvimento. As ferramentas de qualidade estão descritas em [Testes](testing.md).

## Organização atual do código

```text
src/
├── application/
│   ├── categories/
│   │   └── category-use-cases.js
│   └── transactions/
│       ├── create-local-transaction.js
│       └── transaction-use-cases.js
├── domain/
│   ├── categories/
│   │   ├── category-merge.js
│   │   └── category.js
│   ├── dates/
│   │   ├── calendar-date.js
│   │   └── reference-date.js
│   ├── money/
│   │   └── money.js
│   └── transactions/
│       ├── due-status.js
│       ├── transaction-draft.js
│       └── transaction.js
├── infrastructure/
│   └── persistence/
│       ├── indexeddb-category-repository.js
│       ├── indexeddb-database.js
│       └── indexeddb-transaction-repository.js
├── main.js
└── presentation/
    ├── app.js
    ├── categories.js
    ├── category-merge-dialog.js
    ├── styles/
    │   └── main.css
    └── transaction-category-dialog.js
```

O documento `index.html` define os formulários e as listas, carrega a folha de estilos e inicializa `src/main.js`. O ponto de entrada conecta a apresentação aos casos de uso, ao parser monetário e aos repositórios. O formulário de lançamento usa a hierarquia de categorias para mostrar as opções compatíveis e disponíveis.

O caso de uso de cadastro cria uma transação local e aguarda a gravação no IndexedDB. O de listagem lê o repositório e ordena as transações por competência decrescente, preservando a ordem retornada em caso de empate.

O cadastro de categoria gera um UUID v4 local e aguarda a gravação. A apresentação ordena pelo nome as categorias que têm a mesma superior. O domínio valida unicidade no nível da categoria, compatibilidade com a superior e disponibilidade herdada.

`src/domain/categories/category-merge.js` calcula a prévia da mesclagem e as mudanças nos vínculos usando as regras de categoria de `category.js`. O repositório revalida a confirmação e aplica os resultados na mesma transação do IndexedDB.

`src/domain/money/money.js` concentra as operações monetárias e funciona independentemente da apresentação e do armazenamento. [Domínio monetário](domain.md)

`src/domain/dates/` valida e compara datas, aplica os limites dos períodos e obtém a data de referência em um fuso. `src/domain/transactions/due-status.js` usa essa data para calcular a situação de prazo da obrigação. [Datas, períodos e prazos](dates.md)

## Camadas

O fluxo atual usa as quatro camadas. A tabela inclui as responsabilidades previstas para sua evolução.

| Camada         | Responsabilidade                                                                     |
| -------------- | ------------------------------------------------------------------------------------ |
| Presentation   | Renderização da interface, navegação, formulários e interação com o usuário.         |
| Application    | Coordenação dos casos de uso e das operações entre o domínio e serviços externos.    |
| Domain         | Entidades, objetos de valor, regras, invariantes e cálculos financeiros.             |
| Infrastructure | Implementações de armazenamento, autenticação, sincronização e integrações externas. |

Fluxo conceitual de um caso de uso:

```text
Presentation → Application → Domain
                    │
                    └── Contratos ← Infrastructure
```

O domínio não deve depender de componentes de interface, do DOM ou de tecnologias de persistência. A camada de aplicação utiliza contratos quando necessário, e a infraestrutura fornece as respectivas implementações. O ponto de composição conecta essas dependências. A inversão de dependências será aplicada seletivamente, sem abstrações prematuras.

## Tecnologias em uso e previstas

| Área                               | Tecnologia                                                  |
| ---------------------------------- | ----------------------------------------------------------- |
| Interface                          | HTML semântico, CSS responsivo e JavaScript nativo          |
| Navegação                          | SPA com roteamento por hash                                 |
| Persistência local                 | IndexedDB com API nativa                                    |
| Persistência remota                | PostgreSQL por meio do Supabase                             |
| Autenticação e autorização         | Supabase Auth e Row Level Security (RLS)                    |
| Visualização de dados              | Chart.js                                                    |
| Instalação e funcionamento offline | PWA e vite-plugin-pwa                                       |
| Backup                             | JSON versionado, com validação e restauração controlada     |
| Publicação                         | Vercel para a aplicação web; Supabase para serviços remotos |

HTML, CSS, JavaScript e IndexedDB dão suporte ao fluxo atual. As demais escolhas da tabela integram a arquitetura-alvo.

## Dados e integridade

A interface confirma o cadastro após a conclusão da gravação local. O repositório rejeita IDs duplicados e preserva o registro existente. A sincronização planejada exigirá autenticação, isolamento por usuário, controle de concorrência e tratamento de conflitos.

A versão 2 da base local acrescenta o armazenamento `categories` e preserva o armazenamento `transactions` da versão 1. Lançamentos classificados guardam o `categoryId`. A confirmação do vínculo consulta as categorias e grava o lançamento na mesma transação IndexedDB. Os vínculos históricos permanecem registrados quando uma categoria se torna indisponível para novos lançamentos.

O módulo monetário representa valores em centavos inteiros seguros e centraliza o arredondamento. O domínio representa datas financeiras no formato `YYYY-MM-DD` e recebe instantes explicitamente para calcular datas de referência.

Backup e restauração são etapas futuras. A validação deverá considerar a versão do formato e a proteção contra perda de dados.

## Princípios técnicos

- KISS e YAGNI: manter soluções simples e implementar abstrações apenas quando necessárias.
- SRP e SoC: separar responsabilidades entre módulos e camadas.
- DRY: compartilhar regras quando houver duplicação significativa.
- Alta coesão e baixo acoplamento: reduzir dependências desnecessárias.
- Regras financeiras independentes da interface, com testes automatizados.
- HTML semântico, acessibilidade e responsividade como objetivos contínuos.
- Privacidade desde o desenvolvimento, sem dados reais em testes ou no repositório.

## Evolução da arquitetura

A estrutura será ampliada conforme os próximos incrementos. Decisões arquiteturais relevantes poderão ser registradas em ADRs, preservando as justificativas e consequências de cada escolha.

Veja também [Testes](testing.md) e [Segurança](../SECURITY.md).
