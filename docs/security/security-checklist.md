# Segurança
Verificações locais: lint, TypeScript, testes de autenticação/CSRF/autorização, build, npm audit e security:scan.
security:scan é uma varredura básica por assinaturas em arquivos versionáveis; não é certificação de ausência de segredos nem examina todo o histórico. Adicionar scanner dedicado e análise SAST em homologação.
Credenciais e tokens não devem aparecer em stdout. AUTH_SECRET é obrigatório para autenticação/limites; gerar em gerenciador de segredos.
Cookies Secure em staging/production exigem HTTPS. APP_BASE_URL deve refletir exatamente a origem. TRUST_PROXY=false é padrão; true somente atrás de proxy que sobrescreva X-Forwarded-For.
As páginas privadas verificam sessão e as ações verificam novamente papel ativo. Desativar ou alterar usuário encerra sessões.
