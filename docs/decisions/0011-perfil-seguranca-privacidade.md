# APIs da conta pública e privacidade

As operações usam a sessão própria do portal. O servidor extrai a conta do cookie, valida novamente a sessão dentro da transação e limita as consultas à conta autenticada. As rotas privadas respondem com `Cache-Control: no-store`. Mutações exigem origem configurada e o valor `csrf` retornado pelo perfil.

| Rota | Operação |
|---|---|
| `GET /api/conta/perfil/` | Perfil, contatos verificados, preferências e CSRF |
| `PATCH /api/conta/perfil/` | Alterar `name` opcional e `alertPreferences` com listas `areas` e `modalities` |
| `GET /api/conta/sessoes/` | Sessões vigentes com identificador público, datas e indicação da atual |
| `POST /api/conta/sessoes/` | Revogar por `sessionId` ou por `scope` igual a `others` ou `all` |
| `POST /api/conta/contato/` | Iniciar com `action: "start"`, `channel` e `destination`. Confirmar com `action: "confirm"` e o `code` quando aplicável |
| `GET /api/conta/privacidade/` | Consultar as solicitações da própria conta |
| `POST /api/conta/privacidade/` | Registrar solicitação idempotente por tipo `EXPORT` ou `DELETE` |
| `POST /api/conta/privacidade/exportar/` | Gerar e baixar JSON da própria conta, registrando a solicitação de exportação |
| `GET /api/admin/contas/privacidade/?p=1` | Listar pedidos de exclusão para triagem administrativa, com IDs e datas |

Modalidades aceitas nas preferências são `ONLINE`, `IN_PERSON` e `HYBRID`. Preferências são dados do perfil. A inscrição e o consentimento para alertas seguem o fluxo próprio de alertas.

## Sessões e alterações de identidade

A troca de uma credencial Supabase por uma sessão local exige um usuário validado no provedor, uma declaração assinada da mesma identidade e uma autenticação original com menos de dez minutos. A renovação do token não altera a data original usada nessa verificação. O identificador da sessão Supabase é registrado como hash de uso único por toda a janela de troca. A remoção de uma sessão local mantém esse registro até a expiração, inclusive após logout, revogação ou troca de contato.

Na conta local, mudar e-mail requer senha atual e código enviado ao novo endereço. Na conta Supabase, o pedido começa na sessão que trocou a credencial do mesmo usuário do provedor. O provedor confirma o telefone por código e o e-mail pelo seu fluxo de confirmação. Para usar o redirecionamento de e-mail, permita no Supabase a URL HTTPS da aplicação com `/auth/callback?flow=contact`. A confirmação no portal revoga todas as sessões e invalida desafios da conta.

Um novo login com o mesmo identificador Supabase e contato já confirmado pelo provedor permite recuperar a conta após confirmação fora da sessão original. A troca conserva o identificador da conta e os favoritos. Um contato cadastrado em outra conta gera conflito. Contas existentes nunca são associadas automaticamente só por terem o mesmo e-mail ou telefone.

## Exportação, exclusão e retenção

O JSON contém dados de perfil, favoritos, datas de sessões e solicitações da própria conta. A seleção exclui hashes, credenciais, desafios, identificadores de sessão Supabase e dados de outros titulares.

O pedido de exclusão entra na triagem prevista na [política de retenção](../privacy/retention-policy.md). A exclusão física da conta no PostgreSQL remove sessões, favoritos, desafios, solicitações, trocas pendentes e registros de uso único em cascata. O operador responsável avalia também os alertas independentes associados ao contato, o provedor de identidade, a entrega de mensagens e cópias de segurança. Para conta vinculada, suspenda o acesso e trate primeiro a identidade no provedor conforme a decisão registrada. A remoção física fica sujeita à decisão do controlador sobre retenção e escopo.

`npm run maintenance:expire` remove as sessões públicas vencidas, desafios, trocas pendentes e registros de sessão Supabase vencidos. Os pedidos de privacidade permanecem disponíveis para triagem.

As páginas **Minha conta**, **Perfil**, **Segurança** e **Privacidade** usam a sessão do portal no servidor. A proteção de cache e indexação cobre as páginas e APIs da conta. A interface de segurança apresenta os canais disponíveis e recupera o pedido de alteração somente na sessão que o iniciou. Depois da confirmação, a interface orienta o usuário a entrar novamente.

Em 01/12/2026, a configuração pública do projeto Toolsfy-CP indicava e-mail e cadastro habilitados e telefone desabilitado. Antes da produção, aplique a migration com Prisma em ambiente autorizado e homologue a entrega real de e-mail Supabase, incluindo o redirecionamento e as confirmações exigidas pelo projeto. Valide a troca por SMS quando o provedor habilitar o canal.
