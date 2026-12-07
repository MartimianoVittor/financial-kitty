# Arquitetura

## Objetivo

O Financial Kitty é projetado como uma aplicação web modular de gestão financeira pessoal. A arquitetura busca separar regras de negócio, casos de uso, interface e mecanismos de armazenamento, permitindo evolução incremental e testes independentes.

## Estado atual

A implementação existente contém a estrutura mínima da aplicação e a infraestrutura de desenvolvimento. As regras financeiras, a persistência, a autenticação, a sincronização e a instalação como PWA ainda não foram implementadas.

Tecnologias em uso: HTML, CSS, JavaScript com ES Modules, Vite, Node.js e npm para desenvolvimento. As ferramentas de qualidade estão descritas em [Testes](testing.md).

## Organização atual do código

```text
src/
├── main.js
└── presentation/
    ├── app.js
    └── styles/
        └── main.css
```

O documento `index.html` fornece o elemento de montagem `#app` e carrega `src/main.js`. O ponto de entrada importa os estilos, localiza o elemento de montagem e inicializa a apresentação. A função `renderApp` cria a estrutura semântica inicial por meio das APIs do DOM.

## Arquitetura planejada

O código será organizado em quatro camadas, criadas conforme suas responsabilidades forem necessárias.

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

## Tecnologias previstas

| Área                               | Escolha planejada                                           |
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

Essas escolhas representam a arquitetura-alvo e não indicam que as bibliotecas ou serviços já estejam instalados, configurados ou disponíveis.

## Dados e integridade

A estratégia planejada é local-first: operações locais devem ser persistidas antes da confirmação remota, com estados de sincronização explícitos. A sincronização exigirá autenticação, isolamento por usuário, controle de concorrência e tratamento de conflitos. O acesso local e remoto deverá respeitar a separação dos dados de cada perfil.

Valores monetários serão representados em unidades monetárias mínimas por inteiros seguros, com regras centralizadas de arredondamento. Datas financeiras e instantes técnicos terão representações distintas. Essas regras serão detalhadas na documentação do domínio conforme forem implementadas.

O backup deverá ser validado antes da restauração, com controle de versão do formato e proteção contra perda de dados. Nenhum desses mecanismos deve ser considerado operacional nesta etapa.

## Princípios técnicos

- KISS e YAGNI: manter soluções simples e implementar abstrações apenas quando necessárias.
- SRP e SoC: separar responsabilidades entre módulos e camadas.
- DRY: compartilhar regras quando houver duplicação significativa.
- Alta coesão e baixo acoplamento: reduzir dependências desnecessárias.
- Regras financeiras independentes da interface, com testes automatizados.
- HTML semântico, acessibilidade e responsividade como objetivos contínuos.
- Privacidade desde o desenvolvimento, sem dados reais em testes ou no repositório.

## Evolução da arquitetura

As próximas etapas introduzirão conceitos de dinheiro e datas, regras do domínio e uma primeira fatia funcional de transações. A estrutura será ampliada somente quando necessária. Decisões arquiteturais relevantes poderão ser registradas em ADRs, preservando as justificativas e consequências de cada escolha.

Veja também [Testes](testing.md) e [Segurança](../SECURITY.md).
