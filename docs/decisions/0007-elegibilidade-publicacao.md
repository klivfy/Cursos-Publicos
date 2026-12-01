# ADR 0007 — Evidência e gratuidade na publicação

Status: adotado para novas decisões editoriais.

Uma oferta real precisa ter curso gratuito, certificado confirmado e emissão do certificado gratuita. O campo `certificateFree` registra a gratuidade da emissão separadamente da gratuidade do curso. Pode ficar em aberto no rascunho. Emissão paga ou sem confirmação impede aprovação e publicação. Cursos de demonstração continuam sujeitos aos demais critérios e ficam fora do catálogo de produção.

A curadoria registra a URL HTTPS oficial, o trecho que sustenta a decisão, a fonte e a data efetiva da conferência. Uma referência adicional pode ser registrada em **Localização da evidência**. O trecho deve sustentar os fatos verificáveis na fonte, incluindo custo de emissão. Um nome na coluna **Certificador** do CSV indica a instituição associada, sem comprovar por si só as condições de emissão da oferta. A aprovação editorial continua sendo uma decisão separada.

Importação, lista de conferência, transições e diagnóstico usam o mesmo validador. As datas informadas precisam ser válidas, com início anterior ou igual ao fim e conferência sem data futura. A publicação valida também o formato do registro que o catálogo consome.

Publicações anteriores sem o campo novo continuam legíveis e recebem `null` para custo de emissão na API até que sejam verificadas e republicadas. O catálogo ignora registros publicados inválidos na leitura. Quando uma inconsistência só é detectada na leitura dos itens, a página pode mostrar menos itens que o total indicado. A leitura do detalhe retorna indisponível para esse item.

O diagnóstico consulta somente o banco configurado e lista os candidatos que aguardam revisão ou publicação:

```sh
npm run editorial:diagnose
npm run editorial:diagnose -- --institution=enap-catalog-institution --details
```

O relatório distingue dados pendentes, aprovação pendente e cursos que já podem ser publicados. Em **Dados pendentes**, um curso pode contribuir para mais de um campo. O filtro usa o identificador interno da instituição.

Aplicar a migração da coluna antes de disponibilizar a nova versão do aplicativo. A migração deixa o custo da emissão em aberto para registros existentes até a conferência editorial.
