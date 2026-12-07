# Retenção preliminar
As durações em data-inventory.md são propostas técnicas, não avaliação jurídica concluída.
Limpar sessões expiradas e RateLimit expirados diariamente; excluir caixa local após os testes. Antes de apagar relatos ou auditorias, validar a política aprovada, a necessidade de preservação e a cópia de segurança.
Cancelamento desativa imediatamente Alert. Para um pedido individual autorizado, entre como ADMIN no painel editorial e abra **Gerenciar privacidade**. Localize o endereço completo, confira o alvo, marque a confirmação e escolha **Excluir alerta**. A exclusão retira a inscrição do banco ativo, inclusive preferências, consentimento e tokens. A mesma transação registra o administrador, a data e o identificador interno do alerta. Repetir a confirmação anterior preserva uma eventual nova inscrição. Trate a caixa de teste, cópias e restaurações conforme a triagem abaixo. A equipe pode localizar relatos por referência e o administrador pode remover mensagem e resolução do banco ativo. Nessa operação, curso, categoria, status, datas e trilha de auditoria são conservados. Avalie separadamente o alcance do pedido e a necessidade de conservar esses metadados ou cópias.
Dados de produção nunca devem entrar em fixtures ou screenshots.

## Triagem de solicitações

1. Definir e publicar o canal do controlador e quem pode operar solicitações. Evitar receber documentos quando a confirmação de titularidade do canal cadastrado for suficiente.
2. Registrar identificador interno do pedido, data, escopo e resultado. Restringir acesso ao registro e evitar reproduzir o texto de relatos ou e-mails no histórico técnico.
3. Confirmar o vínculo com a conta ou endereço pelo canal autorizado. Suspender um alerta quando apropriado e distinguir a revogação de consentimento da exclusão definitiva.
4. Verificar os sistemas afetados. Para alertas, conferir `Alert`, a caixa local de homologação e qualquer provedor futuro. Para relatos, avaliar se há dado pessoal em texto livre. Para equipe, revogar sessões imediatamente e avaliar obrigações de preservação de auditoria.
5. Decidir e documentar se cabe eliminar, anonimizar ou conservar dados por uma hipótese aplicável. Não habilitar expurgo automático de alertas, relatos ou auditoria até aprovar prazos, exceções e responsável.
6. Registrar o tratamento de cópias de segurança. Aplicar as exclusões pertinentes após uma restauração de produção e antes de reabrir o acesso. Comunicar o resultado pelo canal autorizado.

A [orientação da ANPD](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados-1/direito-dos-titulares) distingue revogação e eliminação. O [texto compilado da LGPD](https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm) traz os direitos e as hipóteses de conservação. A política e os prazos do projeto dependem do controlador e de revisão jurídica.

`npm run maintenance:retention-preview` consulta apenas contagens. Mostra sessões e limites expirados, alertas não verificados ou cancelados há mais de 30 dias e relatos encerrados com texto no prazo de revisão. O prazo de relatos parte da decisão final e usa 365 dias como referência na ausência de configuração completa. O painel apresenta as mesmas contagens e permite abrir a lista de revisão. O [procedimento de operação](../operations/report-privacy-runbook.md) detalha papéis, atendimento e ativação. O comando não retorna e-mails, IDs, mensagens ou tokens e não modifica o banco.

A integração usa dados sintéticos para verificar os cortes. Contabiliza um alerta não verificado, um cancelado e um relato resolvido antigos. Preserva um alerta ativo, um alerta exatamente no limite e um relato aberto, sem alterar as linhas nem incluir identificadores na saída.
