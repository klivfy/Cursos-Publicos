import { database } from "../src/lib/database";
import { importSource } from "../src/modules/imports/service";
import {
  EvgCatalogFile,
  evgSourceKey,
} from "../src/connectors/real/evg-catalog";
const localFile = process.argv
  .find((arg) => arg.startsWith("--file="))
  ?.slice(7);
const key = process.argv.find((a) => a.startsWith("--source="))?.slice(9);
const dryRun = process.argv.includes("--dry-run");
const db = database();
try {
  const actor = await db.administrativeUser.findUnique({
    where: { email: process.env.ADMIN_BOOTSTRAP_EMAIL || "" },
  });
  if (!actor?.active || actor.role !== "ADMIN")
    throw Error(
      "Configure ADMIN_BOOTSTRAP_EMAIL de administrador ativo. Nenhuma credencial fixa é usada.",
    );
  if (localFile !== undefined && (key !== evgSourceKey || !localFile))
    throw Error("Arquivo local disponível para --source=evg-catalog-file.");
  if (key === evgSourceKey && !localFile)
    throw Error("Informe --file=<csv oficial> e --exported-on=AAAA-MM-DD.");
  const connector = localFile
    ? await EvgCatalogFile.fromFile(
        localFile,
        process.argv
          .find((arg) => arg.startsWith("--exported-on="))
          ?.slice(14) || "",
        Number(
          process.argv.find((arg) => arg.startsWith("--offset="))?.slice(9) ??
            0,
        ),
        Number(
          process.argv.find((arg) => arg.startsWith("--limit="))?.slice(8) ??
            20,
        ),
        {
          productionConfirmed: process.argv.includes(
            "--confirm-production-import",
          ),
        },
      )
    : undefined;
  if (connector)
    console.log(
      JSON.stringify({
        plan: dryRun ? "simulação" : "gravação",
        environment: process.env.APP_ENV || "development",
        ...connector.metadata,
      }),
    );
  const sources = key
    ? [{ key }]
    : await db.source.findMany({ where: { type: "FIXTURE", active: true } });
  for (const source of sources) {
    const run = await importSource(
      actor.id,
      source.key,
      dryRun,
      connector,
    );
    console.log(
      JSON.stringify({
        source: source.key,
        id: run.id,
        status: run.status,
        dryRun,
        created: run.itemsCreated,
        updated: run.itemsUpdated,
        unchanged: run.itemsUnchanged,
        sentToReview: run.itemsSentToReview,
        published: run.itemsPublished,
        publicationBlocked: run.itemsPublicationBlocked,
        provenance: connector?.metadata,
      }),
    );
  }
} finally {
  await db.$disconnect();
}
