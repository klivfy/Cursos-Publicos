# ADR 0006 — Identidade dos usuários do catálogo

Decisão do Lote 1. A aplicação Next.js administrará as contas públicas por Prisma no PostgreSQL do Toolsfy. O backend já usa Argon2id, tokens aleatórios, resumos SHA-256, verificação de origem e limites de tentativas. Reutilizar essas primitivas permite revogar uma sessão na próxima requisição. A equipe passa a responder também por confirmação, recuperação e entrega de mensagens transacionais.

## Identidade e acesso

| Quem faz a requisição | Acesso previsto |
|---|---|
| Visitante | Consultar o catálogo, manter favoritos locais, iniciar cadastro, login ou recuperação. |
| Titular de um link válido | Concluir exclusivamente a ação associada ao link, dentro do prazo. |
| Conta pública confirmada e habilitada | Consultar a própria conta, sair e, no Lote 4, gerir seus favoritos. O servidor obtém o ID da conta a partir da sessão. |
| Equipe editorial | Entrar por sua sessão administrativa e usar as permissões existentes de operador, editor ou administrador. |

O mesmo endereço pode pertencer a duas identidades independentes. Uma conta pública não concede acesso editorial. O painel e suas APIs continuam exigindo o cookie administrativo `cp_session`. As três novas tabelas têm RLS habilitada e acesso revogado para os papéis da Data API. As operações devem passar pelo backend com a conexão Prisma. Antes da homologação, conferir que o papel usado por essa conexão tem acesso às tabelas e pode operar sob RLS.

## Ciclo de vida e contratos para os próximos lotes

1. **Cadastro pendente.** Validar o endereço, remover espaços externos e converter para minúsculas. A chave única de e-mail cobre cadastros concorrentes. Criar a conta pendente e o desafio de confirmação em transação. Responder de forma genérica e limitar pedidos por endereço e por rede, inclusive reenvios. O reenvio substitui o desafio da mesma finalidade. Uma falha de entrega permite nova solicitação.
2. **Confirmação.** Proposta de validade de 24 horas. Ao abrir o link, apresentar o formulário. O titular define a senha e, opcionalmente, o nome de exibição. Na submissão, consumir o token uma única vez com filtro por hash, finalidade e validade. Na mesma transação, gravar a senha com Argon2id e a data de confirmação. Assim, quem iniciou o pedido com endereço alheio não escolhe a credencial do titular. Visitas automáticas ao link por verificadores de e-mail não consomem o desafio.
3. **Login.** Validar senha, confirmação e situação da conta no servidor. Emitir token aleatório de 256 bits e persistir somente seu SHA-256 em PublicAccountSession. Usar cookie próprio `cp_public_session`, HttpOnly, SameSite=Lax, Path=/ e Secure em HTTPS. Validade absoluta proposta de oito horas. Rotacionar a sessão anterior no login. A cada acesso privado, consultar a sessão, a expiração e a situação da conta.
4. **Logout.** Exigir POST de mesma origem com CSRF vinculado à sessão pública. Excluir a sessão atual e expirar o cookie. Uma repetição deve terminar com o navegador desconectado. As outras sessões do titular continuam válidas.
5. **Recuperação ou bloqueio.** A recuperação usa desafio específico de até 30 minutos. A troca consome o desafio e revoga todas as sessões em uma transação. Desativar uma conta marca disabledAt e revoga sessões e desafios. Serializar alterações concorrentes pela conta, inclusive emissão de sessão, e revalidar o estado antes da gravação.

PublicAccountToken admite um desafio por conta e finalidade. O navegador recebe o valor aleatório e o banco guarda apenas seu hash. O envio deve usar a origem pública configurada e expor o segredo no fragmento do link para submissão por POST. A confirmação e a recuperação exigem transporte de e-mail transacional em homologação e produção. O Lote 2 deverá implementar esses contratos, inclusive mensagens acessíveis, foco nos erros e suporte a gerenciadores de senhas.

## Dados e privacidade

O cadastro aceita e-mail ou telefone confirmado pelo Supabase. O e-mail e o telefone são opcionais individualmente, mas a conta precisa ter pelo menos um identificador verificado. O nome de exibição é opcional. O banco guarda o vínculo com o ID Supabase, as datas de verificação e os registros temporários da sessão pública. Contas antigas com senha e confirmação por e-mail continuam válidas. A criação da conta não inscreve o titular em alertas. A futura importação dos favoritos locais deve permitir ao titular decidir se deseja associá-los à conta, inclusive em dispositivos compartilhados.

A exclusão de uma conta remove por chave estrangeira suas sessões e desafios. Tratar separadamente cópias de segurança, mensagens já entregues e inscrições em alertas. Manter credenciais, tokens e endereços fora dos logs técnicos. Antes da abertura ao público, atualizar o aviso de privacidade e o inventário com finalidade, canal de atendimento, fornecedor de e-mail e prazos aprovados. Para operação, prever limpeza periódica de sessões e desafios expirados e definir o prazo de descarte das contas pendentes. A data de expiração deve ser verificada no acesso mesmo quando a limpeza estiver atrasada.

## Entrega e ativação

Aplicar primeiro a migration aditiva, com as rotas de conta ainda desativadas. Em homologação, demonstrar que o catálogo anônimo e a autenticação editorial funcionam com o novo esquema e que uma sessão pública nunca abre o painel. Para reverter uma futura ativação, desabilitar as rotas públicas e preservar os registros para análise. O modelo e as restrições adicionais de banco estão no [schema Prisma](../../prisma/schema.prisma) e na [migration](../../prisma/migrations/202611290001_public_accounts/migration.sql).

## Supabase Auth por e-mail e telefone

O login aceita link de acesso por e-mail ou código de uso único por SMS. O callback `/auth/callback` valida o código PKCE no servidor. A rota de sincronização consulta `auth.getUser()` e somente associa à conta e-mail ou telefone que o Supabase informa como confirmado; depois emite a sessão pública usada pelas rotas de favoritos. O logout encerra as duas sessões. As tabelas de conta permanecem privadas, com RLS e acesso à Data API revogado.

Para habilitar o envio no projeto, configurar no painel Supabase **Authentication → URL Configuration** o Site URL `https://cp.toolsfy.com.br` e incluir `https://cp.toolsfy.com.br/auth/callback` em Redirect URLs. Em **Authentication → Providers → Email**, habilitar o link de acesso e configurar SMTP transacional. Em **Phone**, habilitar SMS OTP e selecionar/configurar um provedor de SMS. As credenciais do provedor permanecem nos campos secretos do Supabase; não devem ser copiadas para o repositório ou para variáveis `NEXT_PUBLIC_*`. O redirecionamento de previews deve ser incluído com o domínio exato do preview homologado.

O esquema de conta e telefone já está aplicado ao banco Toolsfy-CP. A aplicação das migrações foi registrada pelo serviço Supabase, e não pelo Prisma.

### Reconciliação do histórico do Prisma · 30/11/2026

O fluxo previsto era `prisma migrate resolve --applied` com uma conexão Prisma autenticada. Esse comando exigia a `DIRECT_URL` de produção, que o ambiente de execução não tinha. Com autorização expressa do responsável, as três linhas (`202611290001_public_accounts`, `202611290002_public_account_favorites` e `202611300001_supabase_public_account_auth`) foram gravadas em `public._prisma_migrations` por `INSERT`, no mesmo formato das seis linhas existentes: `checksum` igual ao `sha256` do arquivo `migration.sql`, `logs` vazio, `started_at` igual a `finished_at` e `applied_steps_count` 0. Essa é uma exceção à regra anterior de não inserir manualmente no histórico.

Antes de gravar em produção, o método foi provado em um banco local: com as nove migrations aplicadas e o histórico reduzido a seis linhas, `prisma migrate status` listou as três como pendentes; após o `INSERT`, disse "Database schema is up to date!", `prisma migrate deploy` respondeu "No pending migrations to apply" e repetir o `INSERT` não duplicou linhas. Em produção, a pré-condição (exatamente seis linhas e nenhuma das três registrada) foi conferida e o `INSERT` carregou essa guarda. O resultado tem nove linhas, com as seis originais intactas. A exceção só é aceitável quando a `DIRECT_URL` não está disponível e deve repetir esse roteiro: validar em banco local, conferir o checksum contra o arquivo e proteger o `INSERT` com a contagem esperada.

### Permissões das tabelas de aplicação · 30/11/2026

As migrations de conta pública já retiravam as permissões de `anon`, `authenticated` e `service_role` das tabelas novas, mas as outras 13 tabelas de aplicação não. Em produção elas mantinham todas as permissões de tabela para os três papéis (inclusive truncar, que ignora RLS), protegidas só pelo RLS sem políticas que o Supabase habilita sozinho e pelo fato de o PostgREST não expor o comando de truncar. A migration `202611300002_rls_application_tables` habilita o RLS nelas (assim um banco criado só pelas migrations também o tem) e retira todas as permissões desses papéis, inclusive em `_prisma_migrations`.

Foi aplicada em produção em 30/11/2026, na mesma transação que registrou a linha em `_prisma_migrations` (checksum igual ao `sha256` do arquivo, `1a381d3e82336d0aad56679cbfaaf3a699fa6af12ab6503cdba6e284c126364b`). A segurança da mudança para o aplicativo vem de três fatos: o cliente Supabase só autentica (nenhuma chamada `.from(...)` no código), as conexões ao banco usam o papel `postgres`, e as 18 tabelas pertencem a `postgres`, cujas permissões a revogação não alcança. Depois da aplicação, medido em produção: 0 permissões para os três papéis (eram 294), 18 de 18 tabelas com RLS, `postgres` com todas as permissões nas 18 e dados intactos. Uma fumaça por HTTP não foi possível: o Vercel Security Checkpoint bloqueia clientes sem navegador interativo, inclusive um Chromium sem interface. Rollback: devolver todas as permissões de tabela aos três papéis nas 14 tabelas.
