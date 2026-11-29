# Revisão de cursos abertos da Enap e do Centro Paula Souza

Consulta às fontes oficiais em 27 de novembro de 2026. As duas ofertas foram carregadas, revisadas e publicadas em uma instância de homologação com PostgreSQL 16 isolado e acesso somente local.

| Registro | Dados confirmados | Referências |
|---|---|---|
| Enap · Inovando na Gestão de Projetos | Curso gratuito, on-line, 25 h, fluxo contínuo e certificado. A página informa ingresso imediato mediante conta, o que fundamenta a classificação “Sem seleção”. São 30 dias para concluir. A Enap exige conclusão das atividades com o aproveitamento mínimo indicado na plataforma. | [Ficha EV.G 956](https://www.escolavirtual.gov.br/curso/956), [serviço oficial da Enap](https://www.gov.br/pt-br/servicos/inscrever-se-em-cursos-autoinstrucionais-na-escola-virtual-de-governo) e [perguntas frequentes da Enap](https://www.enap.gov.br/acesso-a-informacao/perguntas-frequentes/) |
| Centro Paula Souza · Gestão do Tempo | Curso aberto, on-line e gratuito. A Carta de Serviços confirma ingresso nos MOOCs sem teste, e a plataforma informa certificado após as atividades. O link da sala leva ao login. A página pública atual não especifica a carga horária deste curso. As 6 h citadas no anúncio de lançamento ficaram pendentes de confirmação na plataforma atual. | [Catálogo MOOC](https://cursosmooc.cps.sp.gov.br/?lang=pt_br), [categoria com o curso](https://cursosmooc.cps.sp.gov.br/course/index.php?categoryid=4), [Carta de Serviços](https://www.cps.sp.gov.br/institucional/carta-de-servicos/) e [anúncio de lançamento](https://www.cps.sp.gov.br/centro-paula-souza-lanca-curso-livre-a-distancia-de-gestao-do-tempo/) |

## Reproduzir o registro

- **Enap.** Use o [procedimento de importação do CSV oficial](first-real-source.md). No arquivo de 27/11/2026, o curso de ID `956` está no deslocamento `559` entre os registros abertos. Confirme o ID antes de reutilizar o deslocamento em outro arquivo. A importação cria `evg-956` para revisão.
- **Centro Paula Souza.** A migração `202611270005_cps_manual_source` inclui a instituição estadual e a fonte editorial `cps-mooc`. Em `/admin/cursos/`, use **Cadastrar rascunho**. Selecione a fonte **Centro Paula Souza · catálogo MOOC**, informe o identificador `gestao-do-tempo`, o título **Gestão do Tempo**, a área **Desenvolvimento pessoal** e a URL da categoria. Registre as observações da ficha na linha do CPS. O painel cria `cps-mooc-gestao-do-tempo` com histórico e referência original.
- **Revisão.** Abra cada rascunho, confirme a oferta nas referências, informe a data efetiva da conferência e use a situação **Fluxo contínuo**. Grave o método **Sem seleção**, a modalidade **On-line** e o certificado após as atividades. Informe a carga horária confirmada. Aprove e publique em operações distintas.

A origem do CPS é consultada manualmente. O cadastro aceita URLs do portal MOOC configurado e registra apenas os dados mínimos inseridos no formulário. A observação inicial permanece no histórico da fonte. Um identificador repetido retorna conflito e orienta a abrir o rascunho já existente.

## Evidência de homologação

A aprovação antecipada ficou bloqueada pelo servidor para ambos os cursos. Depois da revisão e da aprovação, os detalhes públicos continuaram retornando HTTP 404. A publicação retornou os dois registros na busca com os filtros **On-line** e **Sem seleção**, com detalhes HTTP 200. Cada registro teve quatro eventos de histórico, da criação à publicação. O ensaio da Enap também confirmou a reimportação sem mudanças. A homologação externa depende de uma instância protegida.

## Lote 3 · primeira ficha para o Toolsfy

Em 28/11/2026, a categoria pública do CPS listava **Gestão do tempo** e apontava para a sala 200. O portal MOOC confirmava gratuidade e certificado após a conclusão das atividades. A seção **Cursos livres – MOOC** da Carta de Serviços confirmava o ingresso sem teste de seleção. A carga horária específica e o período de inscrição ficaram a confirmar. [Ficha editorial do lote](lote-3-cps.json)

No painel, o editor pode localizar o registro pela fonte `cps-mooc` e pelo identificador `gestao-do-tempo`. Se for novo, deve usar os campos de `draft` em **Cadastrar rascunho**. Os campos de `review` correspondem à revisão da oferta. A data indica a conferência das fontes, em UTC. Uma nova conferência deve registrar sua própria data.

O ensaio em PostgreSQL 16 local passou pelo login de um editor, pelo cadastro manual e pelas APIs da aplicação. O segundo cadastro retornou 409. A tentativa de aprovar a ficha incompleta retornou 422. O detalhe público retornou 404 após a criação e após a aprovação. A publicação gerou o quarto evento de histórico e tornou a oferta visível na página inicial, no detalhe e na busca com os filtros **On-line** e **Sem seleção**.
