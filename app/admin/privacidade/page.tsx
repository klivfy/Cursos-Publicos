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

  const { expiredTechnicalRecords, candidatesUnderProposedPolicy } =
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
            Relatos resolvidos ou descartados há mais de 365 dias —{" "}
            {candidatesUnderProposedPolicy.resolvedReports}
          </li>
        </ul>
      </section>
      <section className="panel spaced">
        <h2>Atender pedido de exclusão</h2>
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
