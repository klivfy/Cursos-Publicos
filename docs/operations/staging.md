# Homologação do Curso Público

O ambiente precisa de um processo Node 24, PostgreSQL 16 separado e HTTPS. Use o mesmo commit no build, nas migrations e no servidor. O manifesto de exportação estática está associado ao protótipo. A homologação do MVP requer um serviço que execute Next.js e permita acesso privado ao banco.

1. Configure o controle de acesso no proxy ou no provedor para todas as rotas, inclusive as públicas do MVP. Confirme com uma requisição externa anônima que a borda impede o acesso. A política de indexação complementa esse controle.
2. Injete `APP_ENV=staging`, `APP_BASE_URL=https://<host-de-homologacao>`, `AUTH_SECRET` exclusivo, `DATABASE_URL` do banco isolado e `EMAIL_PROVIDER=demo`. Use um diretório privado e efêmero para `LOCAL_MAIL_DIR`. Habilite `TRUST_PROXY` somente se a borda sobrescrever os cabeçalhos de origem. Fixe a versão em `APP_VERSION`.
3. Execute `npm ci`, `npm run db:generate`, `npm run db:migrate`, `npm run build` e `npm start`. Use o bootstrap por stdin para criar um administrador de homologação. Para ensaiar a operação, execute `npm run db:seed` e importe uma fixture antes de trabalhar com dados reais.
4. Verifique o healthcheck, o aviso de homologação, o bloqueio de indexação, os cookies Secure/HttpOnly, a rejeição de origem incorreta e a restrição por papel. Execute a sequência fixture, simulação, revisão, publicação e consulta.
5. Para habilitar a primeira fonte real, confirme arquivo, licença, frequência e formato conforme [avaliação da EV.G](../connectors/first-real-source.md). A revisão deve reter uma evidência de origem e resolução de ambiguidades. Registre a data, o commit e o resultado antes de considerar essa etapa aprovada.

O workflow `.github/workflows/validate.yml` executa a validação do MVP em pull requests com um banco descartável. Homologação pública e produção são etapas separadas.

## Verificação local com modo staging

Em 27/11/2026, o processo Next.js executou com `APP_ENV=staging` e um banco PostgreSQL isolado. Passaram healthcheck, aviso de homologação, cabeçalho de não indexação, robots.txt, redirecionamento administrativo anônimo, rejeição de origem incorreta e flags Secure, HttpOnly e SameSite=Strict no cookie de login. O ensaio conferiu respostas e cabeçalhos da aplicação em loopback com uma origem HTTPS simulada. TLS e controle de acesso na borda aguardam o ambiente remoto.

Com o Next.js em loopback, banco descartável e usuário sintético, execute `npm run staging:check`. Exporte `APP_ENV=staging`, a origem HTTPS simulada em `APP_BASE_URL`, `STAGING_TEST_EMAIL`, `STAGING_TEST_PASSWORD` e, se necessário, `STAGING_CHECK_URL` (padrão `http://127.0.0.1:3100`). O comando recusa endereços fora de loopback, verifica cookies sem expor seus valores e cria uma sessão do usuário de teste. Ele não substitui a verificação da borda TLS.

## Contas públicas · Lote 5

A suíte de navegador cobre cadastro, confirmação, login, bloqueio do painel editorial, favoritos em dois navegadores, recuperação de senha, revogação de sessões e logout. O teste executa axe em seis telas de conta e verifica a navegação por teclado e o refluxo a 375 px. Em 29/11/2026, um ensaio adicional em PostgreSQL descartável com `APP_ENV=staging` entregou a confirmação e a recuperação a um servidor SMTP de captura por TLS e validou a revogação de sessão.

### Aceite no preview da Vercel

1. Use um preview protegido com URL HTTPS estável. Configure `DATABASE_URL` e `DIRECT_URL` para o mesmo banco de homologação isolado do Toolsfy. Confira o destino das duas conexões antes de aplicar as migrations com a revisão do preview.
2. No escopo do preview, configure `APP_ENV=staging`, `APP_BASE_URL` com a origem do preview e um `AUTH_SECRET` próprio. Para e-mails de conta, defina `ACCOUNT_EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT` (465 com TLS ou 587 com STARTTLS obrigatório), `SMTP_USER`, `SMTP_PASSWORD` e `EMAIL_FROM` com o endereço verificado pelo provedor. Armazene as credenciais nos segredos do ambiente. Reimplante o preview para carregar as variáveis.
3. Com uma caixa autorizada para o teste, abra **Minha conta**, faça o cadastro e confirme a entrega e a origem do link. Entre em dois navegadores, salve um curso e confira os favoritos no outro. Solicite a recuperação, redefina a senha e confira que as duas sessões exigem novo login. Entre com a nova senha, saia e tente acessar a área da conta.
4. Percorra as telas de conta com teclado e leitor de tela. Confira os rótulos, o foco nos erros e o anúncio das mensagens de sucesso. Registre a revisão, o leitor e o navegador usados, e o resultado do recebimento dos dois e-mails. A liberação em produção depende desse aceite.

Para suspender novos cadastros e pedidos de recuperação, remova `ACCOUNT_EMAIL_PROVIDER` e reimplante. Para reverter toda a interface de contas, restaure o deployment anterior à ativação. Preserve as migrations aditivas e os registros existentes.

## Ensaio editorial do Lote 10

A revisão subiu em modo homologação sobre a cópia local restaurada. A verificação cobriu a versão, o catálogo e o detalhe, painel e conta autenticados, proteção de cache, cookies e disponibilidade do executor por `HEAD`. Com Auth simulado indisponível e cookies antigos na requisição, nove rotas públicas e da conta local responderam sem consultar o provedor. A tela de entrada manteve a opção de login por senha.

Use o [roteiro de release](editorial-release.md) para repetir as verificações no candidato protegido da Vercel. O ensaio em loopback deixa a proteção de borda da Vercel e a recuperação gerenciada do Supabase para a homologação remota.
