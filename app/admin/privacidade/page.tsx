import { requireAdmin } from "../../../src/modules/authentication/context";
import { retentionPreview } from "../../../src/modules/privacy/retention";
import { AlertForm } from "./alert-form";

export default async function PrivacyAdmin() {
  const { user, csrf } = await requireAdmin();
  if (user.role !== "ADMIN")
    return (
      <>
        <h1>Privacidade</h1>
        <p>Área restrita a administradores.</p>
      </>
    );

  const { expiredTechnicalRecords, candidatesUnderProposedPolicy, reportTextDays } =
    await retentionPreview();
  return (
    <>
      <h1>Privacidade</h1>
      <section className="panel">
        <h2>Prévia de retenção</h2>
        <p>
          Os prazos abaixo estimam o volume para revisão. A prévia apenas conta
          registros.
        </p>
        <ul>
          <li>Sessões expiradas — {expiredTechnicalRecords.sessions}</li>
          <li>
            Limites de requisição expirados — {expiredTechnicalRecords.limits}
          </li>
          <li>
            Alertas sem confirmação há mais de 30 dias —{" "}
            {candidatesUnderProposedPolicy.unverifiedAlerts}
          </li>
          <li>
            Alertas cancelados há mais de 30 dias —{" "}
            {candidatesUnderProposedPolicy.canceledAlerts}
          </li>
          <li>
            <a href="/admin/relatos/?retencao=1">Revisar texto de relatos encerrados há pelo menos {reportTextDays} {reportTextDays === 1 ? "dia" : "dias"}</a>
            {" — "}{candidatesUnderProposedPolicy.resolvedReports}
          </li>
        </ul>
      </section>
      <section className="panel spaced">
        <h2>Atender pedido de privacidade sobre um relato</h2>
        <p>Use a referência para localizar o relato e verifique o escopo do pedido pelo canal de privacidade. A remoção do texto mantém o registro editorial e a trilha de auditoria.</p>
        <form className="formgrid" action="/admin/relatos/">
          <label>Referência do relato
            <input name="referencia" maxLength={100} required />
          </label>
          <div className="controls full"><button className="btn">Localizar relato</button></div>
        </form>
      </section>
      <section className="panel spaced">
        <h2>Atender pedido de exclusão de alerta</h2>
        <p>
          Após verificar a titularidade pelo canal autorizado, localize o alerta
          pelo endereço completo. Trate separadamente as cópias de segurança e
          as mensagens já entregues.
        </p>
        <AlertForm csrf={csrf} />
      </section>
    </>
  );
}
