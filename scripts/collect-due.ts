import { database } from "../src/lib/database";
import { runDueCollection } from "../src/modules/imports/scheduler";

try {
  const result = await runDueCollection();
  console.log(JSON.stringify(result));
  if (result.outcome === "failed" || result.outcome === "partial") process.exitCode = 1;
} finally {
  if (process.env.DATABASE_URL) await database().$disconnect();
}
