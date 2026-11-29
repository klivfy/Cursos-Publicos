# Homologação do Curso Público

O ambiente precisa de um processo Node 24, PostgreSQL 16 separado e HTTPS. Use o mesmo commit no build, nas migrations e no servidor. O manifesto de exportação estática está associado ao protótipo. A homologação do MVP requer um serviço que execute Next.js e permita acesso privado ao banco.

1. Configure o controle de acesso no proxy ou no provedor para todas as rotas, inclusive as públicas do MVP. Confirme com uma requisição externa anônima que a borda impede o acesso. A política de indexação complementa esse controle.
2. Injete `APP_ENV=staging`, `APP_BASE_URL=https://<host-de-homologacao>`, `AUTH_SECRET` exclusivo, `DATABASE_URL` do banco isolado e `EMAIL_PROVIDER=demo`. Use um diretório privado e efêmero para `LOCAL_MAIL_DIR`. Habilite `TRUST_PROXY` somente se a borda sobrescrever os cabeçalhos de origem. Fixe a versão em `APP_VERSION`.
3. Execute `npm ci`, `npm run db:generate`, `npm run db:migrate`, `npm run build` e `npm start`. Use o bootstrap por stdin para criar um administrador de homologação. Para ensaiar a operação, execute `npm run db:seed` e importe uma fixture antes de trabalhar com dados reais.
4. Verifique o healthcheck, o aviso de homologação, o bloqueio de indexação, os cookies Secure/HttpOnly, a rejeição de origem incorreta e a restrição por papel. Execute a sequência fixture, simulação, revisão, publicação e consulta.
5. Para habilitar a primeira fonte real, confirme arquivo, licença, frequência e formato conforme [avaliação da EV.G](../connectors/first-real-source.md). A revisão deve reter uma evidência de origem e resolução de ambiguidades. Registre a data, o commit e o resultado antes de considerar essa etapa aprovada.

O repositório atual não tem um destino GitHub associado. O workflow `.github/workflows/validate.yml` pode ser executado quando houver um repositório autorizado com a revisão disponível. O CI local usa banco de teste descartável. Homologação pública e produção são etapas separadas.

## Verificação local com modo staging

Em 27/11/2026, o processo Next.js executou com `APP_ENV=staging` e um banco PostgreSQL isolado. Passaram healthcheck, aviso de homologação, cabeçalho de não indexação, robots.txt, redirecionamento administrativo anônimo, rejeição de origem incorreta e flags Secure, HttpOnly e SameSite=Strict no cookie de login. O ensaio conferiu respostas e cabeçalhos da aplicação em loopback com uma origem HTTPS simulada. TLS e controle de acesso na borda aguardam o ambiente remoto.

Com o Next.js em loopback, banco descartável e usuário sintético, execute `npm run staging:check`. Exporte `APP_ENV=staging`, a origem HTTPS simulada em `APP_BASE_URL`, `STAGING_TEST_EMAIL`, `STAGING_TEST_PASSWORD` e, se necessário, `STAGING_CHECK_URL` (padrão `http://127.0.0.1:3100`). O comando recusa endereços fora de loopback, verifica cookies sem expor seus valores e cria uma sessão do usuário de teste. Ele não substitui a verificação da borda TLS.
