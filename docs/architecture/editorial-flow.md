# Revisão editorial
Operador salva rascunho e envia para revisão. Editor ou administrador aprova, publica, arquiva, rejeita ou marca desatualizado. Toda ação exige justificativa, sessão válida, papel ativo, origem permitida e token CSRF.

APPROVED não modifica o catálogo. PUBLISHED copia os campos revisados para publishedData. Nova edição volta para IN_REVIEW mas conserva a publicação anterior. Arquivar ou rejeitar retira a publicação. “Descartar rascunho e manter publicação” restaura os campos editáveis do último snapshot e registra o descarte.

O painel compara lado a lado os campos essenciais, mostra JSON original e até 40 alterações recentes com autor, origem, data, antes e depois. O histórico completo permanece no banco.

Gratuidade, ingresso aceito, modalidade, evidência, URL HTTPS sem credenciais, instituição, fonte e verificação são obrigatórios. UNKNOWN e critérios classificatórios impedem publicação nesta versão, uma decisão mais conservadora que publicar informação incompleta.

Nos conectores habilitados, a importação pode atualizar o snapshot após validação. Uma edição ou decisão editorial pode pausar a publicação automática do curso. Um administrador pode retomá-la para a próxima coleta, com justificativa e auditoria.

O formulário aceita salvar um rascunho ainda sem URL, modalidade ou trecho de evidência. A seção **Conferência para publicação** apresenta os campos exigidos pelo mesmo conjunto de regras usado na aprovação. O estado inicial da modalidade é **A confirmar** até que um editor a selecione.
