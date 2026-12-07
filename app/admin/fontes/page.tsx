import { adminPage, editorialScope, editorialScopeOptions } from "../../../src/modules/editorial/scope";
import { formatDateTime, importStatusLabels, label } from "../../../src/modules/editorial/labels";
import { ListPagination, ResultCount, ScopeFields } from "../list-controls";
import { requireAdmin } from "../../../src/modules/authentication/context";
import {
  cpsMoocSourceKey,
  listSources,
} from "../../../src/modules/sources/service";
import { listInstitutions } from "../../../src/modules/institutions/service";
import { evgSourceKey } from "../../../src/connectors/real/evg-catalog";
import { ActionForm } from "../components";
import { isSchedulable } from "../../../src/connectors/registry";
export default async function Sources({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, csrf } = await requireAdmin();
  const params = await searchParams;
  const scope = editorialScope(params);
  const failed = params.falha === "sim";
  const page = adminPage(params.p);
  const [{ rows: sources, total }, options, institutions] = await Promise.all([
    listSources(scope, failed, page), editorialScopeOptions(),
    user.role === "ADMIN" ? listInstitutions() : [],
  ]);
  return (
    <>
      <h1>Fontes e importações</h1>
      <p>
        Fontes de demonstração usam arquivos locais. A EV.G recebe o CSV oficial
        pelo comando de importação. A coleta remota exige autorização.
      </p>
      {user.role === "ADMIN" && (
        <details className="panel">
          <summary>Cadastrar fonte</summary>
          <ActionForm action="/api/admin/source/create/">
            <input type="hidden" name="csrf" value={csrf} />
            <label>
              Identificador
              <input name="key" required pattern="[a-z0-9-]{3,80}" />
            </label>
            <label>
              Nome
              <input name="name" required maxLength={150} />
            </label>
            <label>
              Instituição
              <select name="institutionId" required>
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Formato
              <select name="type">
                {["CSV", "JSON", "API", "HTML", "PDF", "MANUAL"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              URL pública
              <input name="baseUrl" type="url" required />
            </label>
            <label>
              URL dos termos, quando conhecida
              <input name="termsUrl" type="url" />
            </label>
            <p>
              A fonte será criada desabilitada. O cadastro não autoriza coleta.
            </p>
            <button className="btn">Cadastrar fonte</button>
          </ActionForm>
        </details>
      )}
      <form className="formgrid panel spaced">
        <ScopeFields scope={scope} options={options} />
        <label className="check"><input type="checkbox" name="falha" value="sim" defaultChecked={failed} />Somente fontes com falha</label>
        <div className="controls full"><button className="btn">Filtrar fontes</button><a href="/admin/fontes/">Limpar filtros</a></div>
      </form>
      <ResultCount count={total} singular="fonte encontrada" plural="fontes encontradas" />
      {sources.map((s) => {
        const scheduled = process.env.COLLECTION_WORKER_ENABLED === "true" && isSchedulable(s);
        return (
        <section key={s.id} className="panel spaced">
          <h2>{s.name}</h2>
          <p>
            {s.key} · {s.type} · {s.active ? "Ativa" : "Inativa"} ·{" "}
            {s.collectionAllowed
              ? "Coleta permitida"
              : s.key === evgSourceKey
                ? "Importação manual por CSV"
                : s.key === cpsMoocSourceKey
                  ? "Registro editorial manual"
                  : "Aguardando autorização"}
          </p>
          <p>
            Último sucesso: {s.lastSuccessAt ? formatDateTime(s.lastSuccessAt) : "Nenhum"}
            <br />
            Última falha: {s.lastErrorAt ? formatDateTime(s.lastErrorAt) : "Nenhuma"}
            <br />
            Próxima coleta automática:{" "}
            {scheduled ? (s.nextRunAt ? formatDateTime(s.nextRunAt) : "No próximo ciclo") : "Desabilitada"}
          </p>
          {s.lastErrorMessage && <p role="status">{s.lastErrorMessage}</p>}
          {s.collectionFailures > 0 && <p>Falhas ou coletas parciais consecutivas: {s.collectionFailures}.</p>}
          {s._count.courses > 0 && (
            <p><a href={`/admin/cursos/?fonte=${encodeURIComponent(s.id)}&ausente=sim`}>
              Conferir ofertas ausentes em pelo menos duas coletas completas ({s._count.courses})
            </a></p>
          )}
          {user.role === "ADMIN" && (
            <>
              <details>
                <summary>Configurar fonte</summary>
                <ActionForm action="/api/admin/source/" waitForHydration>
                  <input type="hidden" name="csrf" value={csrf} />
                  <input type="hidden" name="id" value={s.id} />
                  <label>
                    Status
                    <select name="active" defaultValue={String(s.active)}>
                      <option value="true">Ativa</option>
                      <option value="false">Inativa</option>
                    </select>
                  </label>
                  <label>
                    Coleta autorizada
                    <select
                      name="collectionAllowed"
                      defaultValue={String(s.collectionAllowed)}
                    >
                      <option value="true" disabled={s.type !== "FIXTURE" &&
                        !isSchedulable({ ...s, active: true, collectionAllowed: true })}>
                        Sim
                      </option>
                      <option value="false">Não</option>
                    </select>
                  </label>
                  <label>
                    Intervalo da coleta em segundos
                    <input
                      name="collectionFrequency"
                      type="number"
                      min={3600}
                      max={2592000}
                      defaultValue={s.collectionFrequency}
                    />
                  </label>
                  <button className="btn">Salvar fonte</button>
                </ActionForm>
              </details>
              {s.key === evgSourceKey ? (
                <p>
                  Execute o CLI com o arquivo oficial. O painel registra o
                  resultado abaixo.
                </p>
              ) : s.key === cpsMoocSourceKey ? (
                <p>Use o cadastro de rascunhos na página de cursos.</p>
              ) : (
                <ActionForm action="/api/admin/import/">
                  <input type="hidden" name="csrf" value={csrf} />
                  <input type="hidden" name="key" value={s.key} />
                  <label>
                    Modo
                    <select name="dryRun">
                      <option value="true">Simular sem alterar cursos</option>
                      <option value="false">Importar ofertas</option>
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      required
                      name="confirmed"
                      value="true"
                    />
                    Confirmo a execução para esta fonte.
                  </label>
                  <button
                    disabled={!s.active || !s.collectionAllowed}
                    className="btn"
                  >
                    Executar coleta
                  </button>
                </ActionForm>
              )}
            </>
          )}
          <h3>Últimas execuções</h3>
          {s.runs.length === 0 && <p>Nenhuma execução.</p>}
          {s.runs.map((r) => {
            const meta = r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata) ? r.metadata : {};
            const collection = meta.collection;
            const metrics = collection && typeof collection === "object" && !Array.isArray(collection) ? collection : null;
            return (
            <details key={r.id}>
              <summary>
                {label(importStatusLabels, r.status)} · {formatDateTime(r.startedAt)}
                {meta.scheduled === true && " · Agendada"}
              </summary>
              <p>
                Execução {r.id} · conector {r.connectorVersion}
              </p>
              <p>
                {r.itemsFound} encontrados; {r.itemsCreated} criados;{" "}
                {r.itemsUpdated} atualizados; {r.itemsUnchanged} sem mudança;{" "}
                {r.itemsRejected} rejeitados; {r.itemsSentToReview} para
                revisão.{" "}
                {r.itemsPublished} {meta.dryRun === true
                  ? "publicações previstas"
                  : "publicações automáticas"}; {r.itemsPublicationBlocked} bloqueados.
              </p>
              {metrics && (
                <p>
                  {metrics.complete === true ? "Coleta completa." : "Coleta incompleta."}{" "}
                  {Number(metrics.itemsWithdrawn) || 0} retiradas oficiais aplicadas.{" "}
                  {Number(metrics.missingForReview) || 0} ofertas com ausência recorrente.
                </p>
              )}
              <p>{r.errorMessage}</p>
              <pre>{JSON.stringify(r.metadata, null, 2)}</pre>
            </details>
            );
          })}
        </section>
        );
      })}
      <ListPagination path="/admin/fontes/" params={{ ...scope, falha: failed ? "sim" : undefined }} page={page} total={total} />
    </>
  );
}
