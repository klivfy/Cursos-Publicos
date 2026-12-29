import { cookies } from "next/headers";
import { configuredSupabase } from "../../src/lib/supabase/config";
import { accountMailMode } from "../../src/modules/public-account/mail";
import { publicCookie } from "../../src/modules/public-account/service";
import { demoAlertsAvailable } from "../../src/modules/privacy/config";
import { catalogSteps } from "../../public/js/pages";
import { SiteChrome } from "../public-site/chrome";
import { SiteIcon } from "../public-site/icons";

export const metadata = { title: "Como funciona | Curso Público" };
export const dynamic = "force-dynamic";

export default async function HowItWorks() {
  const accountCookie = (await cookies()).has(publicCookie);
  return (
    <SiteChrome section="como-funciona" environment={process.env.APP_ENV || "development"}
      supportEnabled={process.env.KLIVFY_SUPPORT_ENABLED === "true"}
      accountsEnabled={accountMailMode() !== null || configuredSupabase() !== null}
      alertsEnabled={demoAlertsAvailable()}
      accountCookie={accountCookie}>
      <div className="wrap page">
        <p className="crumb"><a href="/">Início</a>{"　/　"}Como funciona</p>
        <div className="editorial">
          <h1>Como funciona</h1>
          <h2>Da busca à inscrição</h2>
          <div className="steps">
            {catalogSteps.map(([icon, title, description]) => (
              <article key={title}>
                <SiteIcon name={icon} size={25} />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <h2>Quais cursos entram no catálogo?</h2>
          <p>Cursos gratuitos de instituições públicas, sem vestibular, prova classificatória, análise curricular ou entrevista para ingresso.</p>
          <div className="steps">
            <article>
              <h3>Sem seleção</h3>
              <p>A inscrição segue os requisitos informados. Em algumas turmas, vale a ordem de inscrição.</p>
            </article>
            <article>
              <h3>Seleção por sorteio</h3>
              <p>Quando as vagas são limitadas, um sorteio define quem participa.</p>
            </article>
          </div>
          <h2>Ingresso e avaliação</h2>
          <p>Ingresso é a forma de entrar na turma. Exercícios, provas finais e frequência são critérios aplicados durante o curso e podem ser exigidos para o certificado.</p>
          <h2>Gratuidade e verificação</h2>
          <p>Um curso gratuito não cobra matrícula nem mensalidade. Confira na fonte os requisitos para materiais e certificado. Os detalhes mostram a última verificação e um trecho de evidência ilustrativo.</p>
          <p>Datas e regras podem mudar. Consulte o portal oficial e use “Reportar informação incorreta” nos detalhes para indicar uma divergência.</p>
        </div>
      </div>
    </SiteChrome>
  );
}
