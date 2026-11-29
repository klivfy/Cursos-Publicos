import { database } from "../src/lib/database";
import { retentionPreview } from "../src/modules/privacy/retention";

const db = database();
try {
  console.log(JSON.stringify(await retentionPreview()));
} catch {
  console.error("Não foi possível consultar as contagens de retenção.");
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
