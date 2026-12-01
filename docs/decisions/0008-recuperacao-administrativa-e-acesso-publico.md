# ADR 0008 — Recuperação administrativa e acesso público

Status adotado para o Lote 2.

## Administração

A equipe entra com uma conta administrativa própria. **Segurança** permite alterar a senha com a sessão ativa e a credencial atual. O link **Esqueci minha senha** usa o endereço cadastrado da equipe e responde da mesma forma para endereços conhecidos e desconhecidos. Em produção o envio é processado após a resposta para evitar que o tempo de entrega revele a existência da conta.

O desafio expira em 30 minutos e uma nova solicitação substitui o desafio anterior. O banco guarda o hash do token e o formulário envia o token do fragmento do link por POST. Recuperação e troca encerram todas as sessões administrativas do titular, eliminam desafios pendentes e registram o evento na mesma transação. A emissão de sessão revalida a senha e a atividade da conta com a linha bloqueada. O registro de auditoria contém o identificador da conta, sem senha ou token.

## Acesso público e conciliação

O Supabase Auth é a opção preferencial para novas contas públicas. A aplicação consulta as configurações do provedor e só oferece e-mail ou SMS quando o canal está habilitado. O link usa PKCE, e a sessão local só é emitida depois de o servidor consultar o usuário no Supabase. A senha pública anterior segue disponível para contas que já a possuem. A recuperação dessa senha exige transporte próprio e só se aplica a contas que tenham uma senha cadastrada.

A associação usa o ID do usuário no Supabase. Uma colisão de e-mail ou telefone com uma conta local exige atendimento e verificação das duas origens. A conciliação deve identificar a conta local que detém favoritos e demais dados e validar o acesso à conta antiga e ao novo contato antes de registrar o vínculo no ID original. Conferir vínculos e conflitos em homologação, auditar cada decisão e revogar sessões antigas ao concluir. Manter o login legado enquanto houver contas que dependam dele. A sessão pública usa cookie e tabelas próprios, separados dos acessos à administração.

A consulta a Toolsfy-CP em 01/12/2026 encontrou zero contas em `auth.users` e zero em `PublicAccount`. A configuração informava e-mail habilitado, SMS desativado e cadastro permitido. Repetir a contagem antes da implantação para identificar qualquer conta criada no intervalo.

## Implantação

1. Aplicar em ordem as migrações pendentes pelo fluxo Prisma do projeto. A migração deste lote cria a tabela de recuperação com RLS e revoga acesso aos papéis da API pública.
2. Para recuperação administrativa por e-mail, configurar `ADMIN_EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` e `APP_BASE_URL` em HTTPS no Vercel. Homologar a entrega com um destinatário autorizado antes da ativação. O acesso com senha e a troca autenticada funcionam independentemente desse transporte.
3. Para o acesso público, conferir a origem configurada, a permissão para `/auth/callback` na lista de redirecionamentos do Supabase e a entrega do link com SMTP próprio do Supabase. O SMTP padrão do Supabase pode ter restrições de destinatários. Para oferecer SMS, configurar o provedor de mensagens, habilitar o canal e confirmar a entrega. `PUBLIC_AUTH_EMAIL=false` ou `PUBLIC_AUTH_PHONE=false` permitem ocultar temporariamente um canal.
4. Em desenvolvimento e teste, o e-mail emitido pela aplicação vai para uma caixa local e a recuperação administrativa aceita apenas destinatários `@example.test`. Em operação, `maintenance:expire` também remove desafios administrativos vencidos. Falhas de entrega geram `admin_password_reset_delivery_failed` sem endereços ou tokens.

Referências do provedor. [Acesso por e-mail sem senha](https://supabase.com/docs/guides/auth/auth-email-passwordless) e [SMTP próprio](https://supabase.com/docs/guides/auth/auth-smtp).
