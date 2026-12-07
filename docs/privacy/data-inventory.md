# Inventário preliminar — revisão jurídica necessária
| Dado | Finalidade/justificativa preliminar | Armazenamento | Retenção proposta | Acesso/exclusão |
|---|---|---|---|---|
| Endereço fictício, filtros e aceite versionado | Testar o fluxo de alertas em ambientes controlados | Alert no PostgreSQL | Não confirmado ou cancelado: 30 dias propostos | Equipe autorizada, cancelamento por link e exclusão administrativa conforme procedimento |
| Categoria, texto opcional e resolução de relato | Correção do catálogo, hipótese legal a definir pelo controlador | UserReport | Revisar o texto 365 dias após decisão final, prazo proposto | Operador, editor e admin. Admin pode remover mensagem e resolução com histórico da ação |
| Nome/e-mail de administrador e hash | Controle de acesso da equipe | AdministrativeUser | Enquanto acesso ativo; revisão no desligamento | Admin, desativação imediata |
| Hash de sessão e expiração | Autenticação | Session | 8 horas; limpeza diária recomendada | Aplicação; revogação no logout |
| Auditoria e histórico | Rastreabilidade editorial | AuditEvent/CourseChange | 24 meses, sujeito a revisão | Equipe; restrição de acesso |
| Chave HMAC de limitação | Prevenir abuso sem guardar IP diretamente | RateLimit | Janela de 10 minutos; limpeza diária | Aplicação |
| E-mail e links de teste | Validação local do fluxo | .local-mail, arquivos 0600 | Apagar após teste, máximo 7 dias | Operador do ambiente |
| Favoritos | Conveniência local | localStorage do navegador. Identificadores consultados na API ao abrir a lista | Até remoção pelo visitante no navegador | O titular pode optar por copiar para a conta. Revisar logging da consulta na infraestrutura |
| E-mail, nome opcional, hash de senha e datas da conta | Cadastro e autenticação pública | PublicAccount no PostgreSQL | Durante o uso da conta. Prazo das contas pendentes a aprovar | Backend da aplicação. Solicitações de exclusão pelo canal de privacidade |
| Hashes de sessão e de desafios da conta pública | Acesso, confirmação do endereço e recuperação de senha | PublicAccountSession e PublicAccountToken | Validade de 8 horas, 24 horas e 30 minutos, respectivamente. Definir rotina de descarte | Backend. O logout revoga a sessão atual e a redefinição revoga todas as sessões |
| Destinatário e mensagem com link de uso único | Entrega da confirmação ou recuperação | Caixa local em testes e provedor SMTP quando habilitado | Confirmar retenção com o provedor antes da ativação | Provedor de envio e caixa do destinatário |
| Favoritos da conta pública | Sincronização entre dispositivos | Vínculo entre conta e curso no PostgreSQL | Até remoção do favorito ou exclusão da conta | Titular autenticado, com exclusão em cascata ao apagar a conta |

Não coletamos CPF, RG, nascimento, documentos, histórico acadêmico ou endereço residencial. Não solicite dados sensíveis em mensagens. As retenções são propostas e precisam de implementação operacional/supervisão antes de produção.
