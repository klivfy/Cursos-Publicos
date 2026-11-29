import { ActionForm } from "../../admin/components";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function Cancel({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const value = (await searchParams).token || "";
  return (
    <main className="wrap page">
      <h1>Cancelar alerta</h1>
      <p>
        Confirme abaixo para retirar seu aceite e interromper este alerta.
        Consulte a página de privacidade para solicitar a eliminação de dados.
      </p>
      <ActionForm action="/api/alerts/token/" refresh={false} readLinkToken>
        <input type="hidden" name="action" value="unsubscribe" />
        <input type="hidden" name="token" value={value} />
        <button className="btn">Cancelar meu alerta</button>
      </ActionForm>
      <p>
        <a href="/privacidade/">Privacidade e direitos</a>
      </p>
      <a href="/cursos/">Encontrar cursos</a>
    </main>
  );
}
