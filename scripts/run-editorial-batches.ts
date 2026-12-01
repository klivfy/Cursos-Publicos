import { parseArgs } from "node:util";
import { z } from "zod";
import { database } from "../src/lib/database";
import { runBatchSegment } from "../src/modules/editorial/batch-worker";

const { values } = parseArgs({
  options: { segments: { type: "string", default: "1" }, "batch-id": { type: "string" } },
});
const maxSegments = z.coerce.number().int().min(1).max(100).parse(values.segments);
const batchId = z.cuid().optional().parse(values["batch-id"]);
const db = database();
try {
  for (let segment = 0; segment < maxSegments; segment++) {
    const result = await runBatchSegment(batchId);
    console.log(JSON.stringify(result));
    if (!result.batchId) break;
  }
} finally {
  await db.$disconnect();
}
