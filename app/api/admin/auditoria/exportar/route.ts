import { csv } from "../../../../../src/lib/csv";
import { failure } from "../../../../../src/lib/http";
import { auditFilters, searchAudit } from "../../../../../src/modules/audit/search";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { AppError } from "../../../../../src/lib/security";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiAdmin();
    if (user.role !== "ADMIN") throw new AppError(403, "A auditoria é restrita à administração.");
    const { rows } = await searchAudit(user.id, auditFilters(Object.fromEntries(new URL(request.url).searchParams)), true);
    return new Response(csv([
      ["Data e hora em UTC", "Ação", "Entidade"],
      ...rows.map((row) => [row.createdAt.toISOString(), row.action, row.entity]),
    ]), { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="auditoria.csv"',
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    return failure(error);
  }
}
