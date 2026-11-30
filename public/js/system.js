import { card, icon, mark, select, crumb } from "./ui.js";
const scenarios = {
  Carregamento: "Buscando cursos…",
  Erro: "Não foi possível carregar o catálogo. Tente novamente.",
  Vazio: "Você ainda não salvou nenhum curso.",
  Sucesso: "Preferências salvas.",
  "Sem conexão simulada":
    "Sem conexão. Consulte novamente quando estiver on-line.",
  "Curso indisponível": "Curso indisponível no catálogo.",
  "Curso encerrado": "As inscrições foram encerradas.",
  "Fonte temporariamente indisponível":
    "O portal da instituição está temporariamente indisponível.",
  "Busca sem resultado": "Nenhum curso encontrado para esta busca.",
  "Filtros sem resultado": "Nenhum curso corresponde aos filtros selecionados.",
  "Favorito adicionado": "Curso adicionado aos favoritos.",
  "Alerta criado": "Alerta criado neste protótipo.",
  "Relato enviado": "Relato enviado na demonstração.",
  "Formulário com erro": "Digite um e-mail no formato nome@exemplo.com.",
  "Conteúdo em revisão":
    "Informação a confirmar. Os requisitos estão em revisão.",
};
export function stateView(key) {
  return `<div role="status" class="notice ${/Erro|erro/.test(key) ? "error" : ""}">${icon(key === "Sucesso" ? "check" : "info")} ${scenarios[key] || scenarios.Carregamento}</div>${key === "Carregamento" ? '<div class="skeleton"></div>' : ""}`;
}
export function system(data) {
  return `<div class="wrap page system">${crumb("Design system")}<h1>Design system</h1><p class="lead">Elementos visuais e interações do Curso Público.</p><section><h2>Marca e paleta</h2><p>${mark} Marca provisória. O símbolo de páginas abertas requer desenvolvimento profissional de branding antes da produção.</p><div class="swatches">${["#09664F", "#182F2B", "#F8F8EE", "#E7F3E9", "#2367A3", "#845000", "#A02B22", "#CCD8D0"].map((c) => `<div><b style="background:${c}"></b>${c}</div>`).join("")}</div></section><section><h2>Tipografia, grid e espaçamento</h2><p>Inter local · escala de texto em oito passos, de 12 a 28 px · títulos fluidos de 26 a 55 px · corpo de 16 px · texto auxiliar de 14 px. A grade varia entre uma e três colunas.</p><div class="tokenrow">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `<span><i style="width:var(--spacing-${n})"></i>${n * 4} px</span>`).join("")}</div><p>Raios de 8, 12 e 16 px. Bordas delimitam superfícies. A sombra discreta é reservada a janelas sobrepostas.</p></section><section><h2>Controles e estados</h2><div class="controls">${["Padrão", "Hover", "Foco", "Ativo", "Carregando"].map((k, i) => `<button type="button" class="btn variant${i}" data-example="${k}">${k}</button>`).join("")}<button disabled class="btn">Desabilitado</button><a href="/cursos/">Link do catálogo</a><button class="outline" data-open="example">Abrir modal</button><button class="outline" data-open="sampledrawer">Abrir drawer</button><button class="chip" data-tip aria-controls="tip" aria-describedby="tip" aria-expanded="false">Ajuda</button><span hidden role="tooltip" id="tip">O prazo consta dos detalhes do curso.</span></div><p id="controlmsg" aria-live="polite"></p><div class="formgrid"><label>Nome do curso<input placeholder="Digite um título"></label>${select("m", "Modalidade", ["On-line", "Presencial"])}<label class="check"><input type="checkbox">Com certificado</label><fieldset><legend>Frequência</legend><label class="check"><input type="radio" name="r" checked>Semanal</label><label class="check"><input type="radio" name="r">Quinzenal</label></fieldset><label class="check"><input type="checkbox" role="switch">Ativar avisos</label><label>E-mail<input aria-invalid="true" aria-describedby="exampleerror" value="nome@"><small class="error" id="exampleerror">Digite um e-mail no formato nome@exemplo.com.</small></label></div></section><section><h2>Estados dos controles</h2><p>Use Tab para mover o foco, Espaço para alternar opções e Enter para acionar botões. A matriz mostra o tratamento visual aplicado em cada estado.</p><div class="control-matrix">${[
    ["Padrão", ""],
    ["Hover", "hover"],
    ["Foco", "focus"],
    ["Ativo", "active"],
    ["Desabilitado", "disabled"],
    ["Erro", "invalid"],
  ]
    .map(
      ([label, mode]) =>
        `<fieldset class="sample ${mode}"><legend>${label}</legend><label>Busca<input ${mode === "disabled" ? "disabled" : ""} ${mode === "invalid" ? 'aria-invalid="true" aria-describedby="sample-error"' : ""} value="${mode === "active" ? "Tecnologia" : ""}" placeholder="Curso ou tema"></label>${mode === "invalid" ? '<small id="sample-error">Informe um tema para continuar.</small>' : ""}<label>Modalidade<select ${mode === "disabled" ? "disabled" : ""}><option>On-line</option><option>Presencial</option></select></label><label class="check"><input type="checkbox" ${mode === "active" ? "checked" : ""} ${mode === "disabled" ? "disabled" : ""}>Com certificado</label></fieldset>`,
    )
    .join(
      "",
    )}</div></section><section><h2>Simulador de estados</h2>${select("scenario", "Estado da interface", Object.keys(scenarios))}<div id="scenario">${stateView("Carregamento")}</div></section><section><h2>Ícones, prazo e confiabilidade</h2><div class="controls">${["calendar", "shield", "book", "pin", "monitor", "cert", "heart", "lot", "bell"].map((i) => icon(i, 24)).join("")}</div><dl class="table"><div><dt>Últimas 48 horas</dt><dd>Fim da inscrição próximo no cenário demonstrativo.</dd></div><div><dt>Informação confirmada</dt><dd>Os campos foram conferidos na fonte do exemplo.</dd></div><div><dt>Informação parcialmente confirmada</dt><dd>A fonte esclarece parte dos requisitos.</dd></div><div><dt>Informação a confirmar</dt><dd>Os dados aguardam revisão.</dd></div></dl></section><section><h2>Cards e navegação</h2><div class="cards">${data
    .slice(0, 3)
    .map((c) => card(c, false))
    .join(
      "",
    )}</div><p><a href="/cursos/?view=lista">Ver lista compacta e paginação</a></p></section>${["example", "sampledrawer"].map((id, i) => `<dialog id="${id}" aria-label="${i ? "Drawer" : "Modal"} de exemplo"><button data-close class="close" aria-label="Fechar">${icon("close")}</button><h2>${i ? "Painel lateral" : "Janela de exemplo"}</h2><p>Use Esc ou o botão de fechar para voltar.</p></dialog>`).join("")}</div>`;
}
