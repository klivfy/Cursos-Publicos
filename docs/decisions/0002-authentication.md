# ADR 0002 — Autenticação administrativa inicial
Status: adotado para MVP, revisão independente pendente.

A recuperação e a troca de senha foram acrescentadas no [ADR 0008](0008-recuperacao-administrativa-e-acesso-publico.md).

A fundação já tinha AdministrativeUser, Session e bootstrap com Argon2id. Foram preservados e completados com sessão opaca no banco, em vez de introduzir Auth.js nesta etapa. Esta é uma divergência da preferência do escopo, não uma biblioteca existente de autenticação corporativa.

Senha: Argon2id, memória 19456 KiB, 2 iterações, paralelismo 1, mínimo 14 caracteres no bootstrap. Token aleatório de 256 bits; somente SHA-256 fica na sessão. Cookie HttpOnly, SameSite=Strict, Secure em staging/production, validade de oito horas; troca no login, exclusão no logout e revogação ao alterar acesso. O papel e a atividade do usuário são consultados no servidor a cada ação.

Mutações verificam Origin e CSRF ligado à sessão; login tem limites por identidade e rede. Respostas de falha são genéricas. Não há recuperação de senha, MFA ou provedor corporativo. Evolução recomendada: Auth.js com Microsoft Entra ID e grupos corporativos, preservando a autorização de domínio.

Referências técnicas: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html e https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
