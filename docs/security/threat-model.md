# Ameaças e limites
Atores: visitante anônimo, operador, editor, administrador, fonte externa.
Fronteiras: navegador/API, serviço/PostgreSQL, futuro conector/rede, futuro provedor de e-mail.

Controles implementados: entrada Zod, SQL parametrizado, snapshots revisados, escape HTML legado e React, sessão opaca revogável, Argon2id, Origin/CSRF, limites atômicos no PostgreSQL, tamanho JSON 16 KiB, CSP com nonce de script, nosniff, referrer policy, noindex administrativo, honeypot de relatos e URLs HTTPS.

Riscos pendentes: revisão independente de autenticação própria; ausência de MFA/recuperação; TRUST_PROXY depende de sanitização na borda; limite compartilhado para tráfego sem proxy confiável; CSP mantém style unsafe-inline por compatibilidade visual; requisições remotas não implementadas; retenção precisa de rotina operacional; serviços externos e homologação não configurados.

A fonte real bloqueada não pode gerar SSRF: não há chamada HTTP do adaptador. Isso não equivale a testar proteção SSRF para um futuro conector habilitado.
