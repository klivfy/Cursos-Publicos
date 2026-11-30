import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { AppError, digest } from "../../lib/security";
import {
  validateNormalized,
  type ConnectorContext,
  type CourseSourceConnector,
  type NormalizedCourse,
  type RawSourceItem,
} from "../core";

export const evgSourceKey = "evg-catalog-file";
export const evgExportUrl =
  "https://api-evg.enap.gov.br/v1/cursos/exportar/csv";
const maxBytes = 4_000_000;
export const evgHeaders = [
  "ID do Curso",
  "Nome do Curso",
  "Eixos Temáticos",
  "Competências",
  "Certificador",
  "Conteudista",
  "Carga Horária (h)",
  "Disponibilidade (Dias)",
  "Tipo de Oferta",
  "Apresentação",
  "Público-Alvo",
  "Conteúdo Programático",
  "Data de Lançamento",
];
const rowSchema = z.object({
  "ID do Curso": z.string().regex(/^[1-9][0-9]{0,11}$/),
  "Nome do Curso": z.string().trim().min(3).max(250),
  "Eixos Temáticos": z.string().max(1000),
  "Carga Horária (h)": z.union([
    z.literal(""),
    z.string().regex(/^[0-9]{1,4}$/),
  ]),
  "Tipo de Oferta": z.enum(["Curso Aberto", "Curso Exclusivo"]),
  Certificador: z.string().max(300),
  "Data de Lançamento": z.string().max(30),
});
type CatalogRow = z.infer<typeof rowSchema>;

export function parseEvgCatalog(buffer: Buffer): CatalogRow[] {
  if (!buffer.length || buffer.length > maxBytes)
    throw new AppError(422, "O CSV da EV.G deve ter até 4 MB.");
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    const records: unknown = parse(text, {
      delimiter: "|",
      // The official export contains literal quotes in some unquoted fields.
      relax_quotes: true,
      skip_empty_lines: true,
      max_record_size: 32_768,
      columns: (header) => {
        if (JSON.stringify(header) !== JSON.stringify(evgHeaders))
          throw Error("Unexpected catalog header");
        return header;
      },
    });
    const rows = z.array(rowSchema).min(1).max(4000).parse(records);
    if (new Set(rows.map((row) => row["ID do Curso"])).size !== rows.length)
      throw Error("Duplicate catalog identifier");
    return rows;
  } catch {
    throw new AppError(
      422,
      "CSV inválido ou formato da EV.G alterado. Confira o arquivo oficial antes de importar.",
    );
  }
}

export class EvgCatalogFile implements CourseSourceConnector {
  sourceKey = evgSourceKey;
  sourceName = "Escola Virtual Gov — catálogo público";
  version = "1.0.0";
  execution = "LOCAL_FILE" as const;
  validate = validateNormalized;

  private constructor(
    private readonly rows: CatalogRow[],
    readonly metadata: {
      csvSha256: string;
      exportedOn: string;
      offset: number;
      limit: number;
      openRows: number;
      excludedRows: number;
      productionConfirmed: boolean;
    },
  ) {}

  static async fromFile(
    path: string,
    exportedOn: string,
    offset: number,
    limit: number,
    options: { productionConfirmed?: boolean } = {},
  ) {
    z.iso.date().parse(exportedOn);
    z.number().int().min(0).max(3999).parse(offset);
    z.number().int().min(1).max(50).parse(limit);
    const file = await open(path, "r");
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > maxBytes)
        throw new AppError(422, "Selecione um CSV regular de até 4 MB.");
      const buffer = Buffer.alloc(stat.size);
      let position = 0;
      while (position < buffer.length) {
        const { bytesRead } = await file.read(
          buffer,
          position,
          buffer.length - position,
          position,
        );
        if (!bytesRead)
          throw new AppError(422, "O arquivo mudou durante a leitura.");
        position += bytesRead;
      }
      if ((await file.stat()).size !== stat.size)
        throw new AppError(422, "O arquivo mudou durante a leitura.");
      const rows = parseEvgCatalog(buffer);
      const eligible = rows.filter(
        (row) => row["Tipo de Oferta"] === "Curso Aberto",
      );
      if (offset >= eligible.length)
        throw new AppError(422, "O lote começa depois do último curso aberto.");
      return new EvgCatalogFile(eligible.slice(offset, offset + limit), {
        csvSha256: createHash("sha256").update(buffer).digest("hex"),
        exportedOn,
        offset,
        limit,
        openRows: eligible.length,
        excludedRows: rows.length - eligible.length,
        productionConfirmed: options.productionConfirmed === true,
      });
    } finally {
      await file.close();
    }
  }

  // Em produção a importação por arquivo exige confirmação explícita do
  // operador (--confirm-production-import) e, no serviço, uma simulação prévia
  // do mesmo arquivo e lote. A coleta pela rede continua proibida.
  async canRun({ source }: ConnectorContext) {
    const environment = process.env.APP_ENV || "development";
    const rightSource =
      source.key === this.sourceKey &&
      source.type === "MANUAL" &&
      source.baseUrl === evgExportUrl &&
      !!source.institutionId;
    const environmentAllowed =
      ["development", "test", "staging"].includes(environment) ||
      (environment === "production" && this.metadata.productionConfirmed);
    return {
      allowed: rightSource && environmentAllowed,
      reason: !rightSource
        ? "A importação da EV.G exige o arquivo local e a fonte evg-catalog-file."
        : "Em produção, a importação da EV.G exige --confirm-production-import.",
    };
  }

  async collect(): Promise<RawSourceItem[]> {
    return this.rows.map((row) => ({
      externalId: row["ID do Curso"],
      data: row,
      originalUrl: evgExportUrl,
    }));
  }

  async normalize(
    item: RawSourceItem,
    { source }: ConnectorContext,
  ): Promise<NormalizedCourse> {
    const row = rowSchema.parse(item.data);
    if (!source.institutionId || row["Tipo de Oferta"] !== "Curso Aberto")
      throw new AppError(422, "Oferta não elegível para revisão.");
    const hours = Number(row["Carga Horária (h)"]);
    return {
      sourceId: source.id,
      institutionId: source.institutionId,
      externalId: item.externalId,
      slug: "evg-" + item.externalId,
      title: row["Nome do Curso"],
      knowledgeArea:
        row["Eixos Temáticos"].trim().slice(0, 150) || "A confirmar",
      workloadHours: hours > 0 ? hours : null,
      courseType: row["Tipo de Oferta"],
      evidenceLocation: evgExportUrl,
      contentHash: digest(JSON.stringify(row)),
    };
  }
}
