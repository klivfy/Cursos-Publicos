import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  EvgCatalogFile,
  evgExportUrl,
  evgHeaders,
  evgSourceKey,
  parseEvgCatalog,
} from "../src/connectors/real/evg-catalog";
import type { ConnectorContext } from "../src/connectors/core";

const fields = [
  "886",
  "Oficina fictícia | teste",
  "Gestão Pública",
  "",
  "Enap",
  "",
  "12",
  "30",
  "Curso Aberto",
  "Texto\nem duas linhas",
  "",
  "",
  "27/11/26",
];
const quote = (fields: string[]) =>
  fields.map((value) => '"' + value.replaceAll('"', '""') + '"').join("|");
const sample = (rows: string[][]) =>
  Buffer.from(
    "\uFEFF" + evgHeaders.join("|") + "\r\n" + rows.map(quote).join("\r\n"),
  );
test("CSV da EV.G: separador, BOM, aspas, linhas e colunas específicas", () => {
  assert.equal(
    parseEvgCatalog(sample([fields]))[0]["Nome do Curso"],
    fields[1],
  );
  const literalQuotes = [...fields];
  literalQuotes[1] = 'Oficina fictícia de "catálogo"';
  literalQuotes[9] = "Texto";
  const unquoted = Buffer.from(
    evgHeaders.join("|") + "\n" + literalQuotes.join("|"),
  );
  assert.equal(parseEvgCatalog(unquoted)[0]["Nome do Curso"], literalQuotes[1]);
  assert.throws(
    () => parseEvgCatalog(Buffer.from("<html>Serviço indisponível</html>")),
    /CSV inválido/,
  );
  assert.throws(
    () => parseEvgCatalog(sample([fields, fields])),
    /CSV inválido/,
  );
});
test("importação EV.G exclui curso exclusivo e mantém requisitos desconhecidos", async () => {
  const dir = await mkdtemp(join(tmpdir(), "curso-publico-evg-"));
  const path = join(dir, "test.csv");
  try {
    const exclusive = [...fields];
    exclusive[0] = "887";
    exclusive[8] = "Curso Exclusivo";
    await writeFile(path, sample([fields, exclusive]));
    const connector = await EvgCatalogFile.fromFile(path, "2026-11-27", 0, 20);
    const [item] = await connector.collect();
    assert.equal(connector.metadata.excludedRows, 1);
    assert.equal(item.originalUrl, evgExportUrl);
    const source = {
      id: "source",
      key: evgSourceKey,
      type: "MANUAL",
      baseUrl: evgExportUrl,
      institutionId: "institution",
    } as ConnectorContext["source"];
    const normalized = await connector.normalize(item, {
      source,
      maxItems: 20,
    });
    assert.equal(normalized.workloadHours, 12);
    assert.equal(normalized.free, undefined);
    assert.equal(normalized.admissionMethod, undefined);
    assert.equal(normalized.certificate, undefined);
    assert.equal(connector.validate(normalized).valid, false);
    assert.ok(!Object.keys(item.data).includes("Apresentação"));
    await assert.rejects(
      EvgCatalogFile.fromFile(path, "2026-11-27", 1, 20),
      /último curso/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("importação EV.G em produção exige confirmação explícita e a fonte certa", async () => {
  const dir = await mkdtemp(join(tmpdir(), "curso-publico-evg-"));
  const path = join(dir, "test.csv");
  const previous = process.env.APP_ENV;
  try {
    await writeFile(path, sample([fields]));
    const source = {
      id: "source",
      key: evgSourceKey,
      type: "MANUAL",
      baseUrl: evgExportUrl,
      institutionId: "institution",
    } as ConnectorContext["source"];
    const context = { source, maxItems: 20 };
    const plain = await EvgCatalogFile.fromFile(path, "2026-11-27", 0, 20);
    const confirmed = await EvgCatalogFile.fromFile(path, "2026-11-27", 0, 20, {
      productionConfirmed: true,
    });
    assert.equal(plain.metadata.productionConfirmed, false);
    assert.equal(confirmed.metadata.productionConfirmed, true);

    process.env.APP_ENV = "production";
    const denied = await plain.canRun(context);
    assert.equal(denied.allowed, false);
    assert.match(denied.reason, /--confirm-production-import/);
    assert.equal((await confirmed.canRun(context)).allowed, true);
    for (const wrong of [
      { ...source, key: "outra-fonte" },
      { ...source, type: "FIXTURE" },
      { ...source, baseUrl: "https://exemplo.test/catalogo.csv" },
      { ...source, institutionId: null },
    ])
      assert.equal(
        (
          await confirmed.canRun({
            source: wrong as ConnectorContext["source"],
            maxItems: 20,
          })
        ).allowed,
        false,
      );

    process.env.APP_ENV = "staging";
    assert.equal((await plain.canRun(context)).allowed, true);
  } finally {
    if (previous === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
