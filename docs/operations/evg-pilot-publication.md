# Publicação assistida da EV.G

O piloto usa somente as dez ofertas do [manifesto revisado](../connectors/evg-piloto-f3.json). A etapa seguinte revisa até 50 ofertas por execução, com evidência individual. Gratuidade do curso e da emissão do certificado, ingresso, modalidade e demais condições precisam ser confirmados nas fontes de cada oferta. A preparação do manifesto já registra onde essas condições foram verificadas.

## Preparação do ambiente

1. Use a conexão PostgreSQL do projeto Toolsfy-CP no ambiente de operação autorizado. Confira o plano de restauração e aplique as migrations do repositório com `npm run db:migrate`. Confirme que as quatro migrations editoriais de 01/12/2026 constam como concluídas no histórico do Prisma.
2. Implante a versão correspondente no projeto Vercel `cursos-publicos`. Confirme a versão em `/api/health/`, o acesso administrativo em `/admin/lotes/` e a capacidade de executar o lote no mesmo banco. O executor direcionado abaixo pode ser usado sem agendamento externo.
3. Confirme a evidência nas fichas oficiais se houve alteração desde a conferência. Defina `ADMIN_BOOTSTRAP_EMAIL` com o endereço de um editor ou administrador ativo, na sessão autorizada. Confira o diagnóstico e a preparação do manifesto antes de aplicar.

```sh
npm run editorial:diagnose -- --source=evg-catalog-file --details
npm run editorial:review-evg-pilot
npm run editorial:review-evg-pilot -- --apply
```

A preparação grava as evidências e resolve a duplicata entre as versões em português e espanhol com justificativa. A aprovação e a publicação são decisões posteriores. Se a preparação apontar divergência de versão ou identidade, confira a ficha e o histórico do item antes de retomar.

## Aprovação, publicação e reconciliação

1. Em **Cursos → Operações em massa**, filtre pela plataforma Escola Virtual Gov e pela fonte do catálogo EV.G. Marque individualmente as dez ofertas do manifesto. Confira se a prévia de aprovação contém exatamente essas ofertas e verifique todos os bloqueios.
2. Confirme com justificativa auditável. Se for executar manualmente, copie o identificador da operação na URL e processe apenas esse lote. Se o resultado estiver incompleto, abra o relatório e trate cada bloqueio ou conflito antes de prosseguir.
3. Confira que a aprovação permanece invisível ao público. Monte a prévia de publicação com os mesmos cursos aprovados e confira contagem, versões e decisões. Confirme, processe e exporte o resultado por item.
4. Compare o total de sucessos com os registros em produção e com `/api/courses/evg-<ID>/` e `/cursos/evg-<ID>/`. Cada sucesso precisa de detalhe público, registro de aprovação e publicação no histórico individual. Verifique que ofertas sem evidência continuam ausentes da API e das páginas públicas. Salve o relatório de bloqueios após o processamento com o comando de diagnóstico.

```sh
npm run editorial:run-batches -- --batch-id=<ID_DO_LOTE> --segments=4
```

O relatório do painel distingue o resultado por curso. Uma execução manual retornando zero itens também pode significar que o lote ainda está em processamento ou aguarda nova tentativa. Consulte o estado no painel.

Se houver exposição indevida, crie a prévia de reversão no lote original, confira conflitos de versão, confirme a justificativa e processe apenas o identificador da reversão. Compare novamente as rotas públicas com o estado anterior. Preserve auditoria, identificadores e exportações da aprovação, publicação e reversão.

## Verificação de produção em 01/12/2026

- Vercel atendia com a versão `3e2bfac`; o endpoint de saúde confirmou acesso ao banco.
- No Toolsfy-CP, as 1.031 ofertas importadas estavam em revisão, sem snapshot publicado. Todas ainda estavam sem URL oficial, modalidade, data de verificação e confirmação de gratuidade do curso e de certificado nos respectivos campos. O par 318/627 tinha uma duplicata pendente.
- As quatro migrations da sequência editorial ainda não constavam no histórico Prisma de produção. O executor disponível nesta sessão tinha conexão PostgreSQL local. A inspeção em produção foi somente leitura.

## Resultado do ensaio local

O executor aprovou, publicou e reverteu os dez cursos revisados em PostgreSQL isolado. A publicação totalizou dez respostas individuais na API e dez detalhes públicos no navegador. A listagem confirmou o mesmo total em duas páginas. Após a reversão, a API voltou a responder 404 para os dez cursos, e as páginas deixaram de mostrar os detalhes. O histórico individual manteve a revisão, a aprovação, a publicação e a reversão com autor e justificativa. Uma oferta sem revisão permaneceu bloqueada e invisível nas três etapas.

As dez páginas passaram pelo axe e pelo teste de largura de 320 px depois da correção da quebra de URLs longas na evidência. O ensaio também ajustou o atalho de favoritos para anunciar a mesma contagem exibida visualmente.

## Publicação do piloto em 07/12/2026

A revisão em produção encontrou os 1.031 rascunhos da EV.G sem os campos de publicação. Para as dez ofertas do manifesto, foi possível combinar o CSV com os detalhes públicos das turmas na API oficial da EV.G e com o serviço de cursos autoinstrucionais no Gov.br. Foram publicadas as dez ofertas elegíveis, com prazo da turma informado pela API e registro individual de histórico na execução `evg-pilot-live-20261207`. As demais 1.021 ofertas seguiram em revisão. Esta conferência pontual usou a API pública de detalhes. A coleta recorrente continua pendente de confirmação de cadência, cobertura e condições de uso.

A verificação da publicação encontrou falhas intermitentes de conexão com o Supabase quando as fichas eram acessadas em paralelo. A aplicação na Vercel passa a usar o pooler de transações do Supavisor para a URL do cliente em runtime. As migrations continuam usando `DIRECT_URL`.
