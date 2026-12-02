import { notFound } from "next/navigation";
import { requireAdmin } from "../../../../src/modules/authentication/context";
import { batchFilterOptions, getBatch, type BatchSelection } from "../../../../src/modules/editorial/batches";
import { batchScopeLabels, courseStatusLabels } from "../../../../src/modules/editorial/batch-labels";
import { AppError } from "../../../../src/lib/security";
import { BatchReport } from "./report";

export const metadata = { title: "Lote editorial | Curso Público" };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, csrf } = await requireAdmin();
  if (user.role === "OPERATOR") notFound();
  const { id } = await params;
  let report;
  try {
    report = await getBatch(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  }
  let target = null;
  if (report.action !== "REVERT") {
    const selection = report.selection as BatchSelection;
    const options = await batchFilterOptions(user.id);
    const { kind, value } = selection.scope;
    const name = kind === "PLATFORM" ? value : options.institutions.find(({ id }) => id === value)?.name ?? value;
    const source = options.sources.find(({ id }) => id === selection.sourceId)?.name ?? selection.sourceId;
    target = {
      label: batchScopeLabels[kind] + " · " + name,
      filters: [
        ...(selection.q ? [`título contém “${selection.q}”`] : []),
        ...(selection.status ? [courseStatusLabels[selection.status]] : []),
        ...(source ? [source] : []),
        selection.courseIds ? "seleção manual" : "todos os resultados",
      ],
    };
  }

  return <BatchReport
    initial={{
      ...report,
      createdAt: report.createdAt.toISOString(),
      expiresAt: report.expiresAt.toISOString(),
      confirmedAt: report.confirmedAt?.toISOString() ?? null,
      finishedAt: report.finishedAt?.toISOString() ?? null,
    }}
    csrf={csrf}
    isOwner={report.requestedById === user.id}
    initialExpired={report.expiresAt.getTime() <= Date.now()}
    target={target}
  />;
}
