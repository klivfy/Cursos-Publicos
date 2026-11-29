# ADR 0005: piloto de autenticação corporativa

Proposta para a homologação. Se houver tenant corporativo disponível, adotar OIDC com configuração de tenant único e exigir atribuição explícita ao aplicativo. Aplicar MFA no Entra para o grupo piloto por meio de Conditional Access, após verificar a licença. Manter as permissões editoriais e o estado de revogação no servidor do Curso Público.

A associação a usuários existentes deve passar por provisionamento explícito e usar identificadores estáveis do tenant e da conta. E-mail editável serve para contato. Não deve vincular automaticamente uma conta a um papel administrativo. Começar com escopos OIDC mínimos e avaliar biblioteca mantida antes de introduzir dependência. As URLs de retorno devem pertencer à origem HTTPS de homologação.

Critérios do piloto: usuário atribuído com MFA chega ao papel esperado, usuário desativado ou sem atribuição não entra, token de outro tenant é rejeitado, logout e revogação encerram acesso, e o administrador consegue reverter a troca sem depender das credenciais do novo provedor. Testar falhas de indisponibilidade e retorno inválido. Nenhum tenant ou segredo foi configurado.

Referências: [atribuição obrigatória](https://learn.microsoft.com/en-us/entra/identity-platform/howto-restrict-your-app-to-a-set-of-users) e [Conditional Access para desenvolvedores](https://learn.microsoft.com/en-us/entra/identity-platform/v2-conditional-access-dev-guide).
