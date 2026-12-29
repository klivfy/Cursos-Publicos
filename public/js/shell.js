import { brand, icon, demo } from "./ui.js";
import { klivfy, supportLink } from "./klivfy.js";
export const mainNavigation = [
  ["cursos", "Encontrar cursos"],
  ["como-funciona", "Como funciona"],
  ["para-instituicoes", "Para instituições"],
];

export function shell(
  path,
  saved,
  body,
  environment = "development",
  supportEnabled = false,
  accountsEnabled = environment === "test" || environment === "development",
  alertsEnabled = false,
) {
  const toLinks = (items) =>
    items
      .map(
        ([p, l]) =>
          `<a href="/${p}/" ${path === p ? 'aria-current="page"' : ""}>${l}</a>`,
      )
      .join("");
  const links = toLinks(mainNavigation);
  // No cabeçalho, o botão de destaque já leva ao catálogo.
  const headerLinks = toLinks(mainNavigation.filter(([p]) => p !== "cursos"));
  const alertsLink = alertsEnabled ? '<a href="/alertas/">Alertas</a>' : "";
  const count = () => `<span class="count">${saved.length}</span>`;
  return `<a class="skip" href="#conteudo">Pular para o conteúdo</a><header><div class="wrap top">${brand}<nav class="desktopnav" aria-label="Principal">${headerLinks}</nav><div class="topactions"><a class="favlink" aria-label="Favoritos ${saved.length}" href="/favoritos/">${icon("heart")}<span>Favoritos</span> ${count()}</a><a class="btn maincta" href="/cursos/" ${path === "cursos" ? 'aria-current="page"' : ""}>Encontrar cursos</a><button class="menub" aria-label="Abrir menu" data-open="menu">${icon("menu")}</button></div></div></header><dialog id="menu" aria-label="Menu principal"><button data-close class="close" aria-label="Fechar menu">${icon("close")}</button><h2>Menu</h2><nav>${links}<a href="/favoritos/">Favoritos</a>${alertsLink}${accountsEnabled ? '<a href="/conta/">Minha conta</a>' : ""}</nav></dialog>${environment === "staging" ? '<p class="wrap demo-note">Ambiente de homologação</p>' : ""}<main tabindex="-1" id="conteudo">${body}</main>
  <footer class="sitefoot"><div class="wrap">
    <div class="footgrid">
      <div>${brand}<p>Um projeto da ${klivfy.name} para encontrar cursos gratuitos de instituições públicas. As inscrições são feitas no portal oficial de cada instituição.</p><p><strong>${klivfy.legalName}</strong><br>CNPJ ${klivfy.cnpj}</p></div>
      <nav aria-label="Rodapé">${accountsEnabled ? '<a href="/conta/">Minha conta</a>' : ""}${links}${alertsLink}</nav>
      <nav aria-label="Transparência"><a href="/termos/">Termos de Uso</a><a href="/privacidade/">Privacidade</a><a href="/acessibilidade/">Acessibilidade</a><a href="${klivfy.aboutUrl}">Sobre a Klivfy</a>${supportEnabled ? supportLink : ""}<a href="/design-system/">Design system</a><a href="/admin/login/">Acesso administrativo</a></nav>
    </div>
    <p class="fine">${environment === "production" ? "Confirme prazos, vagas e requisitos na fonte oficial da instituição." : demo}</p>
  </div></footer><div id="toast" role="status" aria-live="polite"></div>`;
}
