import {
  card,
  icon,
  tag,
  status,
  crumb,
  brand,
  mark,
  demo,
  safeCourse,
  esc,
  slugify,
} from "./ui.js";
import { pagination } from "./catalog.js";
import { pageSize } from "./catalog-query.js";
import { alerts, contact, reportForm } from "./forms.js";
import { klivfy, institutionalEmailLink, supportLink } from "./klivfy.js";

export const catalogIndependentPages = [
  "para-instituicoes",
  "termos",
  "acessibilidade",
];
export const catalogSteps = [
  [
    "compass",
    "Encontre",
    "Busque por tema e filtre os cursos que combinam com sua rotina.",
  ],
  ["shield", "Confira", "Veja os requisitos, os prazos e a forma de ingresso."],
  [
    "external",
    "Inscreva-se",
    "Acesse o portal oficial da instituição para fazer a inscrição.",
  ],
];
export const steps = `<div class="steps">${catalogSteps
  .map(
    ([i, t, p]) => `<article>${icon(i, 25)}<h3>${t}</h3><p>${p}</p></article>`,
  )
  .join("")}</div>`;
export function home(
  data,
  saved,
  summary = { open: 0, institutions: 0, online: 0 },
  demonstration = true,
  alertsEnabled = true,
) {
  return `<section class="hero"><div class="wrap hero-inner"><div class="intro">${tag("Catálogo de oportunidades")}<h1>Encontre cursos públicos, <em>gratuitos</em> e sem vestibular</h1><p>Descubra cursos gratuitos oferecidos por instituições públicas. Confira os requisitos e faça sua inscrição no site oficial.</p><form action="/cursos/" class="query"><label for="homeq">O que você quer aprender?</label><div class="searchbox">${icon("search", 21)}<input id="homeq" name="q" placeholder="Busque por curso, tema ou instituição"><button class="btn">Buscar</button></div><small>Exemplos: <a href="/cursos/?q=tecnologia">tecnologia</a>, <a href="/cursos/?q=gestão">gestão</a> ou <a href="/cursos/?q=IFRS">IFRS</a></small></form></div><div class="atlas"><img src="/art/hero.svg" alt=""></div></div><div class="wrap shortcuts">${[
    ["monitor", "On-line", "mode"],
    ["cert", "Com certificado", "certificate"],
    ["calendar", "Inscrições abertas", "status"],
    ["shield", "Sem seleção", "entry"],
    ["pin", "Em São Paulo", "uf"],
  ]
    .map(
      ([i, t, k]) =>
        `<a class="chip" href="/cursos/?${k}=${encodeURIComponent(k === "uf" ? "SP" : t)}">${icon(i, 16)}${t}</a>`,
    )
    .join(
      "",
    )}</div></section><section class="stats"><div class="wrap statrow">${[
    ["book", String(summary.open), "cursos com inscrições abertas"],
    ["bank", String(summary.institutions), "instituições públicas"],
    ["monitor", String(summary.online), "cursos on-line"],
    ["shield", "", "Data de verificação em cada curso"],
  ]
    .map(
      ([i, n, t]) =>
        `<div>${icon(i, 26)}<span>${n ? `<strong>${n}</strong> ` : ""}${t}</span></div>`,
    )
    .join(
      "",
    )}</div></section><section class="wrap section"><div class="sectionhead"><div><h2>Cursos em destaque</h2></div><a class="outline" href="/cursos/">Ver todos os cursos</a></div>${demonstration ? '<p class="demo-note">' + icon("info", 14) + " Indicadores do catálogo de demonstração.</p>" : ""}${data.length ? "" : "<p>Nenhum curso publicado no momento.</p>"}<div class="cards">${data
    .slice(0, 6)
    .map((c) => card(c, saved.includes(c.slug)))
    .join(
      "",
    )}</div></section><section class="pale"><div class="wrap section"><h2>Como funciona</h2>${steps}<a href="/como-funciona/">Conhecer os critérios do catálogo</a></div></section><section class="wrap section split"><div><h2>Da fonte oficial até você</h2><p>O Curso Público organiza oportunidades. Cada instituição oferece seus cursos e recebe as inscrições no próprio portal.</p><p>Requisitos e datas podem mudar. Confira a data de verificação e consulte a fonte antes de se inscrever.</p></div>${alertsEnabled ? `<div class="panel"><h2>Teste os alertas de cursos</h2><p>Escolha os assuntos que deseja acompanhar.</p>${alerts(data)}</div>` : ""}</section>`;
}
export function detail(c, data, saved, reportsEnabled = true) {
  if (!c)
    return emptyPage(
      "Curso indisponível",
      "A oferta procurada não está no catálogo demonstrativo.",
    );
  // Os endereços saem do texto original; o restante usa o texto escapado.
  const institutionPage = `/instituicoes/${slugify(c.sigla)}/`,
    areaPage = `/areas/${slugify(c.area)}/`;
  c = safeCourse(c);
  const lot = c.entry === "Seleção por sorteio",
    open = [
      "Inscrições abertas",
      "Fluxo contínuo",
      "Últimas 48 horas",
    ].includes(c.status);
  const outside = (label) =>
    `<a class="btn" target="_blank" rel="noopener noreferrer" href="${c.url}">${label} ${icon("external", 16)}</a>`;
  const notice = !c.url
    ? "Fonte temporariamente indisponível."
    : c.status === "Encerrado"
      ? "As inscrições foram encerradas."
      : "Confira a situação antes de se inscrever.";
  const enrollment =
    open && c.url
      ? `${outside("Ir para a inscrição oficial")}<small>Abre o portal da instituição em outra aba. Confira os requisitos no portal oficial.</small>`
      : `<p class="notice">${notice}</p>${c.url ? `${outside("Conferir no site da instituição")}<small>Abre o portal da instituição em outra aba.</small>` : ""}`;
  const education = /^sem escolaridade/i.test(c.education)
    ? "Não há escolaridade mínima."
    : c.education === "Não informada"
      ? "Não informada. Consulte a fonte antes da inscrição."
      : c.education;
  const assessment =
    {
      Exercícios: "A aprendizagem é acompanhada por exercícios ao longo das unidades.",
      "Frequência mínima": "A turma exige frequência mínima, conforme os critérios da instituição.",
      "Prova final": "Há uma prova final após as aulas.",
      "Não informada": "Os critérios ainda precisam de confirmação.",
    }[c.assessment] || c.assessment || "Consulte os critérios na fonte oficial.";
  const certificate = c.certificate
    ? c.certificateRequirements || "Consulte os critérios de emissão do certificado."
    : c.certificate === false
      ? "O curso não prevê certificado."
      : "Emissão de certificado a confirmar.";
  const place =
    c.city && c.city !== "Não informada"
      ? c.city + (/^[A-Z]{2}$/.test(c.uf) ? `, ${c.uf}` : "")
      : c.mode === "On-line"
        ? "On-line"
        : "Cidade não informada";
  const related = data
    .filter((x) => x.slug !== c.slug && x.area === c.area)
    .slice(0, 3);
  return `<div class="wrap page">${crumb('<a href="/cursos/">Cursos</a>　/　Detalhes')}<div class="detail"><div><h1>${c.title}</h1><p class="lead"><a href="${institutionPage}">${c.institution}</a> · ${c.sigla}</p><p>Curso gratuito na área de <a href="${areaPage}">${c.area.toLowerCase()}</a>, ${c.hours == null ? "com duração a confirmar" : "com carga horária de " + c.hours + " horas"} e atividades em formato ${c.mode.toLowerCase()}.</p></div><aside class="panel enroll"><h2>Inscrição no curso</h2>${status(c)}<p><strong>${c.deadline}</strong></p><p>${c.mode} · ${c.hours == null ? "duração a confirmar" : c.hours + " horas"}<br>${c.certificate == null ? "Certificado a confirmar" : c.certificate ? "Com certificado" : "Sem certificado"}</p>${enrollment}<button class="outline" data-fav="${c.slug}" aria-pressed="${saved.includes(c.slug)}">${icon("heart")} ${saved.includes(c.slug) ? "Remover dos favoritos" : "Salvar nos favoritos"}</button><button class="outline" data-share>${icon("external", 16)} Compartilhar</button></aside><div class="reading"><section class="tint"><h2>Como é o ingresso?</h2><strong>${icon(lot ? "lot" : "shield")} ${c.entry}</strong><p>${lot ? "Não há prova, mas a vaga depende de sorteio entre as pessoas inscritas." : c.entry === "Ordem de inscrição" ? "As vagas são preenchidas pela ordem de inscrição, até o limite da turma." : c.entry === "Sem seleção" ? "Você não precisa fazer vestibular, prova classificatória, análise curricular ou entrevista." : "A forma de ingresso precisa ser confirmada na fonte oficial."}</p></section><h2>Sobre o curso</h2><p>${c.description || c.summary || "Consulte o programa completo na instituição."}</p><h2>Requisitos e certificado</h2><dl class="table"><div><dt>Escolaridade mínima</dt><dd>${education}</dd></div><div><dt>Avaliação durante o curso</dt><dd>${assessment}</dd></div><div><dt>Certificado</dt><dd>${certificate}</dd></div><div><dt>Local</dt><dd>${place}</dd></div></dl><h2>Fonte e verificação</h2><div class="panel"><strong>${c.status === "Informação a confirmar" || !c.url ? "Informação a confirmar" : c.education === "Não informada" ? "Informação parcialmente confirmada · escolaridade pendente" : c.demo ? "Informação confirmada no cenário demonstrativo" : "Informação verificada na fonte"}</strong><blockquote>${c.evidence || "Confira a evidência na fonte oficial."}</blockquote><small>${c.evidenceLocation || c.sigla} · Verificado em ${c.verified}</small><p>${c.url ? `<a href="${c.url}" target="_blank" rel="noopener">Consultar portal da instituição</a>` : "Fonte temporariamente indisponível"}</p>${reportsEnabled ? '<button data-open="report" class="outline">Reportar informação incorreta</button>' : ""}</div><details><summary>Histórico de verificação</summary><p>${c.verified} · ${c.demo ? "Revisão dos campos do exemplo demonstrativo." : "Última verificação publicada."}</p></details></div></div>${related.length ? `<h2>Cursos relacionados</h2><div class="cards">${related.map((x) => card(x, saved.includes(x.slug))).join("")}</div>` : ""}${reportsEnabled ? `<dialog id="report" aria-labelledby="reportTitle"><button class="close" data-close aria-label="Fechar relato">${icon("close")}</button><h2 id="reportTitle">Reportar informação incorreta</h2>${reportForm(c.id)}</dialog>` : ""}</div>`;
}
// Página própria de uma instituição ou área.
export function groupPage(group, result, saved) {
  const { title, path, filters } = group,
    total = result.total,
    pages = Math.ceil(total / pageSize),
    query = new URLSearchParams(filters);
  return `<div class="wrap page">${crumb(`<a href="/cursos/">Cursos</a>　/　${esc(title)}`)}<h1>${esc(title)}</h1><p class="lead">${total === 0 ? "Nenhum curso com inscrição disponível no momento." : `${total} ${total === 1 ? "curso gratuito" : "cursos gratuitos"} no catálogo.`}</p><p><a href="/cursos/${total ? "?" + esc(query) : ""}">${total ? "Filtrar estes cursos no catálogo" : "Ver todos os cursos"}</a></p>${total ? `<h2 class="visually-hidden">Cursos</h2><div class="cards">${result.items.map((c) => card(c, saved.includes(c.slug))).join("")}</div>${pagination(result.page, pages, (n) => (n === 1 ? path : `${path}?p=${n}`))}` : ""}</div>`;
}
export function emptyPage(title, body) {
  return `<div class="wrap page empty">${icon("book", 40)}<h1>${title}</h1><p>${body}</p><a class="btn" href="/cursos/">Encontrar cursos</a></div>`;
}
export function editorial(
  path,
  data,
  alertsEnabled = true,
  {
    institutionalContactEnabled = false,
    supportEnabled = false,
    showDemoContact = true,
  } = {},
) {
  const content = {
    "para-instituicoes": [
      "Para instituições",
      `<p class="lead">Ajude as pessoas a encontrar informações claras sobre os cursos da sua instituição.</p><h2>Dados que ajudam quem procura</h2><p>Informe título, edital ou página oficial, modalidade, prazos, localidade, requisitos, certificado e forma de ingresso. A atualização desses campos evita deslocamentos e inscrições fora do prazo.</p><h2>Correções e colaboração</h2><p>Indique o curso e o endereço da fonte oficial. Quando a opção estiver disponível, use o botão “Reportar informação incorreta” na ficha do curso.</p>
      ${institutionalContactEnabled ? `<div class="panel"><h2>Contato institucional</h2><p>Para parcerias ou informações institucionais, escreva para ${institutionalEmailLink}. Inclua “Curso Público” no assunto e, se houver, o link da fonte oficial. Envie somente informações necessárias ao contato.</p></div>` : showDemoContact ? `<div class="panel"><h2>Contato demonstrativo</h2><p>Use dados fictícios. Este formulário funciona só no navegador.</p>${contact()}</div>` : ""}
      ${supportEnabled ? `<p>Para falhas na aplicação, use ${supportLink}.</p>` : ""}`,
    ],
    termos: [
      "Termos de Uso",
      `<p>Versão preliminar para revisão antes do lançamento.</p>
      <h2>Quem mantém o catálogo</h2>
      <p>O Curso Público é um projeto da <strong>${klivfy.legalName}</strong>, CNPJ ${klivfy.cnpj}, com sede na ${klivfy.address}.</p>
      <h2>Como usar o Curso Público</h2>
      <p>O catálogo organiza informações sobre cursos gratuitos oferecidos por instituições públicas. As instituições responsáveis recebem as inscrições, definem a forma de ingresso e decidem sobre vagas e certificados. Quando houver indicação de dados demonstrativos, as ofertas são exemplos para testar a aplicação.</p>
      <h2>Fontes e atualização</h2>
      <p>As fichas mostram a fonte e a data da última conferência quando disponíveis. Datas e requisitos podem mudar. Consulte o portal oficial antes de se inscrever, enviar documentos ou se deslocar. Cada portal externo informa seus próprios termos e práticas de privacidade.</p>
      <h2>Uso responsável e correções</h2>
      <p>Use os canais para informações sobre o catálogo. Evite spam, conteúdo malicioso e tentativas de acesso a áreas restritas. Use “Reportar informação incorreta” na ficha do curso quando disponível. Envie somente informações sobre a oferta e evite documentos ou dados pessoais.</p>
      <h2>Marcas e materiais das instituições</h2>
      <p>Marcas, editais e materiais de terceiros seguem as condições de uso nas fontes de origem. A menção a uma instituição identifica quem oferece o curso.</p>
      <h2>Privacidade e contato</h2>
      <p>Consulte o <a href="/privacidade/">Aviso de Privacidade do Curso Público</a> para saber como os dados são tratados e como solicitar atendimento de privacidade.</p>
      ${institutionalContactEnabled ? `<p>Para questões institucionais, escreva para ${institutionalEmailLink}.</p>` : ""}
      ${supportEnabled ? `<p>Para problemas técnicos, acesse ${supportLink}.</p>` : ""}`,
    ],
    acessibilidade: [
      "Acessibilidade",
      "<p>Use Tab para percorrer links e campos, Enter para ativar links e Esc para fechar janelas. O primeiro link permite pular diretamente ao conteúdo.</p><h2>Leitura e apresentação</h2><p>Os estados dos cursos usam texto e ícones. A interface acompanha o zoom, as cores forçadas e a preferência por movimento reduzido do navegador.</p>",
    ],
    alertas: [
      "Alertas de cursos",
      alertsEnabled
        ? '<p class="lead">Escolha suas preferências e confira a prévia do alerta.</p><div class="panel">' +
          alerts(data, true) +
          "</div>"
        : "<p>O cadastro de alertas está indisponível. Você pode salvar cursos nos favoritos deste navegador.</p>",
    ],
  };
  const [t, body] = content[path];
  return `<div class="wrap page">${crumb(t)}<div class="editorial"><h1>${t}</h1>${body}</div></div>`;
}
