# Política de segurança

## Estado do projeto

O Financial Kitty encontra-se em desenvolvimento inicial. Ainda não existe uma versão funcional de produção com suporte estabelecido. Não utilize a aplicação para armazenar dados financeiros reais ou informações sensíveis nesta etapa.

## Comunicação de vulnerabilidades

Problemas comuns de funcionamento, sem informações sensíveis, podem ser descritos pelos canais de acompanhamento do projeto disponíveis no GitHub.

Para uma possível vulnerabilidade, utilize o recurso privado do GitHub quando ele estiver habilitado: acesse a área de segurança do repositório, abra a seção de avisos de segurança e procure a opção **Report a vulnerability**. Consulte as [instruções do GitHub para relatórios privados](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately).

Se esse recurso ainda não estiver disponível, não divulgue a vulnerabilidade em uma issue pública. A definição de um canal privado alternativo permanece pendente.

Um relatório deve descrever o comportamento observado, a revisão ou versão afetada, o impacto potencial e o contexto necessário para reprodução, utilizando somente dados fictícios. Não inclua senhas, tokens, dados de terceiros ou informações financeiras reais. Não realize testes sem autorização em sistemas ou contas de terceiros.

Os relatórios serão avaliados conforme a disponibilidade dos responsáveis pelo projeto. Não há prazo de resposta ou política de suporte garantidos nesta etapa.

## Práticas atuais

- Controle de alterações na ramificação principal por Pull Requests e verificações obrigatórias.
- Monitoramento de dependências, alertas e atualizações de segurança por Dependabot.
- Secret scanning e Push protection para reduzir o risco de exposição de credenciais.
- Permissões mínimas no workflow de integração contínua e não persistência das credenciais de checkout.
- Exclusão de arquivos privados e artefatos de testes do versionamento.
- Utilização de dados fictícios nos testes.

Esses mecanismos são camadas de prevenção e diagnóstico, não uma garantia de ausência de vulnerabilidades.

## Informações que não devem ser publicadas

Não inclua credenciais, tokens, backups pessoais, estados de autenticação, dados financeiros reais ou logs internos no repositório, em relatórios públicos, em issues ou em Pull Requests. Arquivos `.env.example`, quando necessários, devem conter somente nomes de variáveis e valores ilustrativos não sensíveis.

Caso uma credencial seja exposta, ela deve ser revogada ou substituída prontamente. Remover o arquivo do Git não é suficiente para invalidar a credencial ou eliminar cópias históricas.

## Evolução da segurança

A arquitetura prevê autenticação, autorização por usuário, políticas de isolamento de dados, validação das operações financeiras e proteção das rotinas de sincronização e restauração. Esses controles serão implementados e testados conforme as funcionalidades forem desenvolvidas.

A presente política não afirma que a aplicação já está pronta para produção ou que possui certificação de segurança, conformidade regulatória ou criptografia de ponta a ponta.
