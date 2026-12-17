# Histórico de alterações

Este documento registra as mudanças relevantes do Financial Kitty. As alterações ainda não publicadas ficam na seção **Não publicado**. Versões de distribuição serão registradas quando houver uma publicação efetiva.

## Não publicado

### Categorias

- Cadastro e listagem de categorias hierárquicas, com compatibilidade para receitas, despesas ou ambas.
- Categoria principal opcional no cadastro de lançamentos, com validação de compatibilidade e disponibilidade na gravação.
- Migração do IndexedDB da versão 1 para a 2, acrescentando o armazenamento de categorias e preservando os lançamentos existentes.
- Testes de retomada da migração após fechar uma conexão antiga, persistência e unicidade em cadastros simultâneos.

### Lançamentos locais

- Operações monetárias em BRL, datas de calendário, datas de referência por fuso e situação de prazo.
- Cadastro de receitas e despesas com descrições sugeridas ou digitadas e vencimento opcional.
- Persistência no IndexedDB e listagem por competência após recarregar a página.
- Carregamento da interface pelo Vite ou pelo Live Server.
- Testes automatizados do domínio, dos casos de uso, da persistência e do fluxo de cadastro em navegador.

### Estrutura e desenvolvimento

- Inicialização da aplicação web com Vite, HTML, CSS e JavaScript modular.
- Organização do ponto de entrada e da camada de apresentação.
- Renderização da interface inicial com o título Financial Kitty.
- Remoção dos recursos demonstrativos do projeto inicial.
- Padronização dos finais de linha e das regras de exclusão do Git.
- Validação da existência do elemento de montagem da aplicação durante a inicialização.

### Qualidade e testes

- Configuração do ESLint e do Prettier.
- Configuração do Vitest para testes unitários e de integração.
- Inclusão de um teste de diagnóstico do ambiente de testes.
- Configuração do Playwright e inclusão de um teste de carregamento da aplicação em cinco ambientes de navegador.
- Configuração do GitHub Actions para verificar dependências, formatação, análise estática, testes e build.
- Consolidação das regras de exclusão do Prettier, eliminando duplicações.
- Ampliação das exclusões do ESLint para arquivos gerados, diretórios privados e configurações locais.

### Segurança e manutenção

- Proteção da ramificação principal com Pull Requests e verificações obrigatórias.
- Configuração das exclusões de credenciais, dados privados e artefatos de testes.
- Ativação do monitoramento de dependências e das proteções contra exposição de segredos no GitHub.
- Fixação das referências das actions do GitHub por identificadores SHA completos.

### Documentação

- Preparação da documentação pública inicial sobre arquitetura, testes, contribuição e segurança.

## Estado de publicação

O projeto permanece em desenvolvimento inicial, com versão `0.0.0` no manifesto. Ainda não há uma versão funcional de gestão financeira publicada. O licenciamento está em definição.
