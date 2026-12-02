# Teste com leitores de tela

Execute a mesma versão em NVDA com Firefox ou Chrome no Windows, VoiceOver com Safari no iOS e TalkBack com Chrome no Android. Registre sistema, navegador, leitor, versão e evidência do resultado. O Playwright e o axe cobrem parte da estrutura e do comportamento. A fala e a experiência com cada tecnologia exigem sessão manual.

| Fluxo | Resultado esperado |
| --- | --- |
| Entrada no catálogo | O link de salto leva ao conteúdo. O título e o campo de busca têm nomes distintos. |
| Filtros no celular | O leitor anuncia o painel, o estado dos controles e os filtros ativos. O foco volta ao acionador ao fechar. |
| Detalhes | O status, o prazo e a forma de ingresso podem ser entendidos sem cor ou ícone. O link informa o destino oficial. |
| Favorito e relato | A mudança de estado e a confirmação são anunciadas. Erros apontam para o campo e a ação corretiva. |
| Alerta | Campos, consentimento, confirmação local e cancelamento são compreensíveis na ordem de navegação. |
| Painel | Login, fila, comparação de versões e ações editoriais são operáveis com teclado. Rótulos e estados são anunciados. |
| Indicadores e auditoria | Cada indicador informa o total e abre a lista filtrada. A fila anuncia o total e mantém os filtros na paginação. Na comparação, o leitor distingue a última publicação do rascunho. Os filtros de auditoria e o link de download têm nomes claros. |
| Operações em massa | A busca e a paginação levam o foco ao título dos resultados. A contagem é anunciada ao selecionar um curso, trocar de página e escolher todos os resultados. A prévia recebe foco ao abrir. Após confirmar, o foco passa à situação do lote. Atualizações de progresso são anunciadas sem mover o foco. O leitor permite encontrar motivos por curso e os links de exportação. |
| Área da conta | O leitor anuncia a página atual e encontra o link de salto. No perfil, o erro de áreas leva ao campo e o salvamento é anunciado. Em segurança, a troca de contato leva ao título da confirmação e a revogação anuncia o resultado. Em privacidade, o download e o protocolo de exclusão são anunciados, e a confirmação é operável por teclado. |

Capture falhas com os passos e o resultado esperado. Use dados demonstrativos. Corrija primeiro problemas que impeçam encontrar, compreender, enviar ou revisar uma informação. A execução manual com leitores de tela permanece pendente.

O cenário de regressão administrativo verifica que a região nomeada **Conferência para publicação** expõe os itens pendentes e que a recusa do servidor aparece em uma região viva de status. A execução com leitores de tela reais continua pendente.
