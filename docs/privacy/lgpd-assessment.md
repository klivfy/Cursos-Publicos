# Adequação do Curso Público à LGPD

Revisão técnica em 27 de novembro de 2026. Escopo do MVP Next.js com PostgreSQL, catálogo público, administração editorial, relatos e alertas de demonstração. A identidade do controlador, a natureza jurídica da operação e a infraestrutura de produção ainda precisam ser formalizadas. As bases e durações propostas exigem decisão documentada antes da coleta correspondente.

| Requisito | Adequação técnica | Condição operacional |
|---|---|---|
| Princípios e minimização, art. 6º | Navegação sem conta. Favoritos no navegador com limpeza integral. O relato exige curso e categoria, admite até 500 caracteres opcionais e orienta a evitar dados pessoais e sensíveis. O formulário de contato só funciona no navegador. | Revisar campos livres, inclusive observações editoriais. Reduzir logs no host, proxy, banco e observabilidade. Documentar testes e responsáveis. |
| Hipótese legal, arts. 7º, 10, 11 e 23 | O sistema distingue busca, segurança, conta administrativa, relato e alerta. Relatos em produção exigem ativação explícita e aviso configurado. | Registrar hipótese legal para cada finalidade. Se o controlador privado considerar legítimo interesse para correção e segurança, avaliar finalidade, necessidade, balanço e salvaguardas. Se for ente público, examinar atribuição e finalidade pública aplicáveis. Dado sensível inserido por engano exige contenção e tratamento próprio. |
| Consentimento, art. 8º | Aceite destacado, desmarcado por padrão, específico para ensaio com identificadores fictícios. O banco registra momento, origem e versão do texto. O link cancela sem conta e invalida tokens. Novos links usam fragmento, fora da URL enviada no GET. | Manter alertas reais desativados. Antes de habilitá-los, revisar finalidade, texto, prova de aceite, renovação quando mudar a finalidade e atendimento à revogação e à eliminação. Registros legados com versão nula não comprovam aceite do texto novo. |
| Transparência, art. 9º | Aviso acessível em `/privacidade/`, servido sem consulta ao banco do catálogo. Publica identidade e canal institucionais configurados, finalidades, direitos e informações de conservação e compartilhamento de relatos. | Preencher o aviso a partir da operação efetiva. Incluir fornecedores, responsabilidades e transferências aplicáveis, inclusive à borda e nos logs. Auditar o aviso na configuração de destino. |
| Direitos, arts. 18 e 19 | O envio fornece referência. Painel busca por referência. O administrador pode remover mensagem e resolução, preservando categoria, situação, datas e trilha da ação. O texto removido não volta por meio de formulário aberto antes da remoção. | Operar canal gratuito e monitorado. Confirmar a titularidade proporcionalmente. Tratar confirmação e acesso em formato simplificado imediatamente ou declaração completa em até 15 dias, nos termos do art. 19. Avaliar separadamente os demais pedidos e normas aplicáveis. A referência localiza o relato e não autoriza sua divulgação. |
| Término e conservação, arts. 15 e 16 | Exclusão local de favoritos, cancelamento de alertas e remoção administrativa de texto. A rotina técnica elimina sessões e limites expirados. A prévia de retenção exibe contagens. | Definir prazos por finalidade, hipóteses de conservação e bloqueios para preservação. Aplicar e registrar a política também em logs, caixa local, fornecedores e cópias. A redação de um relato no banco ativo não elimina cópias e metadados por si só. |
| Crianças e adolescentes, art. 14 | Sem conta pública, idade, documentos ou alertas reais. Aviso pede apenas dados do curso no relato. | Considerar melhor interesse conforme público e circunstâncias dos fluxos. Avaliar de novo antes de adicionar cadastro, rastreamento ou outros dados de menores. |
| Governança, arts. 37, 38 e 41 | Inventário, trilha editorial, rotina de incidentes e separação de papéis. | Manter registro das operações. Indicar encarregado quando aplicável e publicar canal. Avaliar necessidade de relatório de impacto. Revisar e documentar a operação dos fornecedores. |
| Segurança e incidentes, arts. 46 a 48 | Autorização no servidor, CSRF, sessão, logs sem texto removido, tokens armazenados como hash no banco e caixa de teste com permissões restritas. | Verificar TLS, acesso mínimo e MFA administrativo, restauração, higiene de logs e prazos de comunicação conforme a Resolução CD/ANPD nº 15/2024. Manter registro de incidentes com dados pessoais por pelo menos cinco anos, observadas obrigações adicionais. |
| Fornecedores e transferências, arts. 33 a 36 | Sem provedor externo de alertas no MVP. | Inventariar hospedagem, banco, cópias, proxy, e-mail e suporte. Avaliar se há transferência internacional e registrar mecanismo válido, contratos e destinatários quando aplicável. |

## Configuração e aceite

1. Aplicar a migração `202611270006_privacy_controls`. As colunas novas são opcionais para preservar a leitura dos registros existentes. A migração não atribui aceite retroativo nem remove dados.
2. Configurar `PRIVACY_CONTROLLER_NAME` e `PRIVACY_CONTACT_EMAIL` com identidade e canal aprovados. Conferir `/privacidade/` no host publicado e testar entrega do canal antes da divulgação.
3. Para habilitar relatos em produção, revisar base legal, prazo, compartilhamento e atendimento. Configurar `PRIVACY_REPORT_RETENTION_INFO`, `PRIVACY_REPORT_SHARING_INFO` e `PRIVACY_REPORTS_ENABLED=true`. Os dois textos são públicos e devem refletir práticas efetivas. A aplicação verifica presença e formato, enquanto a aprovação do conteúdo é responsabilidade do controlador.
4. Confirmar com dados fictícios que o aviso aparece antes da coleta, que o visitante recebe referência e que o administrador autorizado consegue localizar e remover os textos. Conferir que o histórico da remoção não guarda cópia do conteúdo.
5. Ensaie um pedido de titular. Registre protocolo, data, verificação proporcional, sistemas abrangidos, decisão, resposta e evidência de execução em meio restrito. Se a referência não bastar para estabelecer vínculo, evite revelar conteúdo até concluir a verificação. Encaminhe pedidos que exigem eliminação além do texto a quem opera o banco e backups.
6. Homologue a limpeza de registros técnicos expirados e o tratamento de cópias. A caixa local pode conter endereços antigos e links de teste. Revise seu conteúdo e execute a política aprovada sem copiar dados pessoais para QA, fixtures ou logs.
7. Se houver alertas antigos com dados reais, inventarie banco e caixa local, impeça novas ativações indevidas, trate os registros conforme a hipótese e retenção aplicáveis e documente o procedimento de exclusão. A publicação desta versão não altera registros antigos automaticamente.

## Armazenamento no navegador

O código revisado usa cookie para a sessão administrativa e armazenamento local para favoritos iniciados pelo visitante. A página de privacidade informa suas finalidades. Refaça o inventário na infraestrutura publicada, incluindo eventuais cookies da borda. Qualquer telemetria, publicidade ou outro mecanismo opcional exige avaliação de finalidade, base legal e controles antes da ativação.

## Ensaio operacional local

O build foi executado com perfil de produção em loopback e banco descartável. Com configuração incompleta, os formulários de alerta e relato ficaram indisponíveis e a API de relato recusou gravação. Com configuração sintética completa, o aviso exibiu controlador e práticas de compartilhamento, o relato retornou referência e a remoção do texto exigiu sessão administrativa válida e proteção CSRF. O PostgreSQL confirmou a remoção da mensagem e da resolução. A integração também verificou a restrição por papel, repetição sem novo evento de auditoria e prevenção de regravação do texto. Esse ensaio não acessou produção nem destinatários externos.

`npm run ci:validate` passou com seis migrações em banco vazio, seed, lint, tipos, build, 28 testes de dados, domínio e integração e 21 testes Playwright. O ensaio de restauração conferiu 14 tabelas no PostgreSQL local.

## Referências oficiais

- [Lei nº 13.709/2018, texto compilado](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm)
- [ANPD — direitos dos titulares](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados-1/direito-dos-titulares)
- [ANPD — comunicação de incidentes](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis)
- [Resolução CD/ANPD nº 15/2024](https://bibliotecadigital.mj.gov.br/bitstream/1/12879/2/RES_ANPD_2024_15.html)
- [ANPD — guia de segurança da informação para agentes de pequeno porte](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte)
- [ANPD — guia de cookies e proteção de dados pessoais](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-cookies-e-protecao-de-dados-pessoais.pdf/%40%40display-file/file)
- [ANPD — Enunciado nº 1/2023 sobre crianças e adolescentes](https://bibliotecadigital.mj.gov.br/bitstream/1/10215/2/Enunciado_ANPD_2023_1.html)
- [Resolução CD/ANPD nº 19/2024 — transferências internacionais](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)
