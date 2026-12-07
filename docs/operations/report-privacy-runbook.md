# Operação de privacidade dos relatos

O relato serve para verificar e corrigir informações do catálogo. O formulário pede o curso, a categoria e uma descrição opcional. A referência gerada após o envio permite localizar o registro, inclusive quando o curso sai do catálogo. Oriente o visitante a evitar nomes, documentos, contatos e informações sensíveis.

## Papéis e revisão

| Responsável | Rotina proposta |
|---|---|
| Controlador do Curso Público | Aprovar finalidade e hipótese legal, identidade e canal público, prazo e exceções, destinatários, cópias de segurança e pessoas autorizadas. Registrar titular e substituto de cada função. |
| Atendimento de privacidade designado | Monitorar o canal em dias úteis. Registrar referência, data, escopo e resultado em local restrito. Validar o vínculo e encaminhar a decisão à administração. |
| Equipe editorial | Revisar a fila `/admin/relatos/` em dias úteis, conferir a fonte oficial e registrar a decisão editorial. Encaminhar ao atendimento de privacidade os casos com possível dado pessoal indevido. |
| Administrador da aplicação | Executar a remoção autorizada no painel e revisar semanalmente a fila de retenção. Verificar se a ação ficou registrada no histórico. |
| Operação da infraestrutura | Confirmar a janela das cópias, os acessos dos fornecedores e a aplicação das remoções após uma restauração. Publicar a configuração aprovada e verificar o ambiente. |

A Klivfy está identificada institucionalmente no site. A confirmação formal do controlador e do encaminhamento de `privacidade@klivfy.com` para o Curso Público segue o [roteiro de canais da Klivfy](klivfy-channels.md). A designação das pessoas responsáveis e de seus substitutos fica no registro interno de operação.

## Atendimento e retenção

1. Abra **Privacidade** no painel e localize o relato pela referência. Confirme o escopo e o vínculo pelo canal autorizado antes de divulgar informações ou atender o pedido. A referência serve para localizar o registro.
2. Analise o texto e a resolução. Avalie se há necessidade de preservar informações ou se o pedido alcança metadados, registros operacionais ou cópias. Para essa decisão, use o procedimento de [retenção](../privacy/retention-policy.md).
3. Quando autorizado, abra **Remover texto por privacidade** no detalhe do relato, confira a referência e confirme. A operação limpa a mensagem e a nota de resolução no banco ativo. Curso, categoria, status, datas e trilha de auditoria permanecem. Se a página indicar alteração concorrente, recarregue e confira o registro antes de confirmar.
4. Abra o histórico e confirme o registro da remoção. Registre o resultado do pedido pelo canal autorizado sem copiar o texto removido. Em restauração, reaplique as remoções pertinentes antes de liberar o acesso.
5. Na revisão semanal, use o atalho de retenção em **Privacidade**. A lista mostra relatos resolvidos ou improcedentes com texto após o prazo da decisão final. A referência técnica proposta é de 365 dias. A fila e o aviso público usam o prazo configurado. Use `npm run maintenance:retention-preview` para consultar só os totais. A equipe avalia as exceções caso a caso antes da remoção.

## Configuração e verificação em produção

Confirme o projeto `cursos-publicos` da Vercel vinculado a `cp.toolsfy.com.br`. As variáveis aprovadas devem ter escopo **Production**. Use uma configuração sintética e um banco isolado para homologar.

| Variável | Valor para produção |
|---|---|
| `PRIVACY_CONTROLLER_NAME` | Identidade institucional formalmente confirmada. |
| `PRIVACY_CONTACT_EMAIL` | Canal verificado e monitorado, com responsável e substituto. |
| `PRIVACY_REPORT_RETENTION_DAYS` | Número inteiro positivo de dias contados desde a decisão final. |
| `PRIVACY_REPORT_RETENTION_INFO` | Texto público aprovado sobre remoção, exceções, metadados remanescentes e cópias. O prazo numérico aparece automaticamente no aviso. |
| `PRIVACY_REPORT_SHARING_INFO` | Texto público aprovado com os destinatários e as finalidades efetivas, incluindo os fornecedores que processam os relatos, conforme o inventário confirmado. |
| `PRIVACY_REPORTS_ENABLED` | `false` durante a preparação. Usar `true` na liberação controlada com a configuração completa. |

Em homologação protegida, valide o aviso em `/privacidade/`, o formulário em uma ficha, a referência e a triagem no painel, o filtro de retenção e a remoção auditada com um relato fictício. Para produção, implante a versão que contém as ações anteriores com as migrations aplicadas. Ao liberar o recurso, publique um novo deployment para aplicar as variáveis, confira o aviso e a disponibilidade do formulário em uma ficha real. Para suspender recebimentos, defina `PRIVACY_REPORTS_ENABLED=false` e publique a configuração. O painel continua disponível para tratar os relatos que já chegaram.
