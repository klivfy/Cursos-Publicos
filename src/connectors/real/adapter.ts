import type {
  CourseSourceConnector,
  ConnectorContext,
  RawSourceItem,
  NormalizedCourse,
} from "../core";
import { validateNormalized } from "../core";
import { AppError } from "../../lib/security";
/** Formal adapter deliberately blocked. No unverified endpoint or automated request. */
export class PendingOfficialConnector implements CourseSourceConnector {
  sourceKey = "evg-official-pending";
  sourceName = "Escola Virtual Gov — aguardando autorização";
  version = "0.1.0-disabled";
  async canRun(_context: ConnectorContext) {
    return {
      allowed: false,
      reason:
        "URL de dados, licença e permissão de coleta ainda não confirmadas.",
    };
  }
  async collect(_context: ConnectorContext): Promise<RawSourceItem[]> {
    throw new AppError(
      403,
      "Coleta real desabilitada: aguarda autorização documentada.",
    );
  }
  async normalize(
    _item: RawSourceItem,
    _context: ConnectorContext,
  ): Promise<NormalizedCourse> {
    throw new AppError(422, "Formato oficial ainda não confirmado.");
  }
  validate = validateNormalized;
}
