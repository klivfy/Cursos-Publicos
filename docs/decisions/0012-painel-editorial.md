# Painel editorial e auditoria

O painel filtra os indicadores pela instituição vinculada ao curso no catálogo e pela fonte. Os links mantêm esse recorte e abrem listas com total e até 30 registros por página. Uma fonte está associada ao recorte institucional quando cadastrada para a instituição ou quando contém cursos dela. Uma duplicata entra no recorte quando pelo menos um dos dois cursos pertence a ele. A contagem usa os mesmos filtros da lista correspondente.

**Publicados** abre cursos com publicação vigente, inclusive quando existe um rascunho em revisão. **Em revisão** e **Desatualizados** seguem a situação editorial do rascunho. **Relatos novos**, **Possíveis duplicatas** e **Fontes com falha** levam a seus respectivos estados. A última importação segue o recorte das fontes.

## Fila e comparação

A fila filtra por gratuidade, certificado, ingresso, fonte e evidências, dados da oferta ou duplicata. A consulta avalia a elegibilidade com a regra de publicação e a mesma condição de duplicata usada nas operações em massa. A fila inclui ofertas reais importadas, em revisão, aprovadas ou desatualizadas. Um curso pode apresentar mais de um motivo. O total conta cada curso uma vez no filtro escolhido.

Para reconciliar a página e o total, a fila percorre candidatos em blocos de 250 em um snapshot de leitura. As demais listas paginam diretamente no banco. Safras grandes devem ser medidas com a base representativa no Lote 10, antes de decidir sobre índices ou materialização.

A página do curso mostra os campos alterados entre o rascunho e a última publicação. Rótulos, valores lógicos e estados são apresentados em português. A página distingue primeira publicação e rascunho sem diferenças nos campos comparados. A prévia de operações em massa usa o mesmo comparador dos campos que já exibia.

## Auditoria e permissões

O menu reflete as permissões existentes. Operadores trabalham nas filas e no apoio à revisão. Editores também acessam operações em massa. Administradores acessam usuários, privacidade e auditoria. O servidor exige sessão e verifica o papel administrativo para consultar e exportar eventos.

A busca aceita ação, entidade, período em UTC e referência técnica exata de curso, lote, duplicata, fonte ou importação. A tela mostra os horários em Brasília. O CSV exporta os filtros aplicados, em UTC, até 1.000 eventos, com apenas data, ação e entidade. A projeção evita carregar metadados livres, IP e identificadores de autores. As referências técnicas usadas na tela não acompanham o CSV.

A gestão ampliada de conectores e o atendimento público seguem os ciclos posteriores previstos no plano.
