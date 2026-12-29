import type { ReactNode } from "react";
import { klivfy } from "../../public/js/klivfy";
import { mainNavigation } from "../../public/js/shell";
import { demo } from "../../public/js/ui";
import { SiteBrand } from "./icons";
import { NavigationActions } from "./navigation-actions";

export function SiteChrome({ section, environment, supportEnabled, accountsEnabled, alertsEnabled, accountCookie, children }: {
  section: string;
  environment: string;
  supportEnabled: boolean;
  accountsEnabled: boolean;
  alertsEnabled: boolean;
  accountCookie: boolean;
  children: ReactNode;
}) {
  const links = (showCatalog: boolean) => mainNavigation
    .filter(([path]) => showCatalog || path !== "cursos")
    .map(([path, name]) => <a key={path} href={`/${path}/`} aria-current={section === path ? "page" : undefined}>{name}</a>);
  const accountLink = accountsEnabled && <a href="/conta/">Minha conta</a>;
  const alerts = alertsEnabled && <a href="/alertas/">Alertas</a>;

  return (
    <div id="app" className="min-h-screen">
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <header>
        <div className="wrap top">
          <SiteBrand />
          <nav className="desktopnav" aria-label="Principal">{links(false)}</nav>
          <NavigationActions accountCookie={accountCookie} current={section === "cursos"} menu={
            <nav aria-label="Navegação do menu">
              {links(true)}
              <a href="/favoritos/">Favoritos</a>
              {alerts}
              {accountLink}
            </nav>
          } />
        </div>
      </header>
      {environment === "staging" && <p className="wrap demo-note">Ambiente de homologação</p>}
      <main tabIndex={-1} id="conteudo">{children}</main>
      <footer className="sitefoot">
        <div className="wrap">
          <div className="footgrid">
            <div>
              <SiteBrand />
              <p>Um projeto da {klivfy.name} para encontrar cursos gratuitos de instituições públicas. As inscrições são feitas no portal oficial de cada instituição.</p>
              <p><strong>{klivfy.legalName}</strong><br />CNPJ {klivfy.cnpj}</p>
            </div>
            <nav aria-label="Rodapé">{accountLink}{links(true)}{alerts}</nav>
            <nav aria-label="Transparência">
              <a href="/termos/">Termos de Uso</a>
              <a href="/privacidade/">Privacidade</a>
              <a href="/acessibilidade/">Acessibilidade</a>
              <a href={klivfy.aboutUrl}>Sobre a Klivfy</a>
              {supportEnabled && <a href={klivfy.supportUrl}>Suporte técnico na Klivfy</a>}
              <a href="/design-system/">Design system</a>
              <a href="/admin/login/">Acesso administrativo</a>
            </nav>
          </div>
          <p className="fine">{environment === "production"
            ? "Confirme prazos, vagas e requisitos na fonte oficial da instituição."
            : demo}</p>
        </div>
      </footer>
    </div>
  );
}
