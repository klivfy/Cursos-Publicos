import { csv } from "../../lib/csv";
import { batchActionLabels, batchItemLabels, issueMessages } from "./batch-labels";
import type { exportEditorialBatch } from "./batches";

export function editorialBatchCsv(report: Awaited<ReturnType<typeof exportEditorialBatch>>) {
  const header = ["Lote", "Operação", "Curso", "Título", "Situação", "Versão na prévia", "Versão resultante", "Tentativas", "Motivos"];
  const rows = report.items.map((item) => [
    report.id, batchActionLabels[report.action], item.courseId, item.title, batchItemLabels[item.status],
    item.expectedVersion, item.resultVersion, item.attempts, issueMessages(item.issues).join(" | "),
  ]);
  return csv([header, ...rows]);
}
