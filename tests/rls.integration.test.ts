import assert from "node:assert/strict";
import test from "node:test";
import { database } from "../src/lib/database";

test("toda tabela de aplicação tem RLS habilitada, sem depender do Supabase", async () => {
  if (process.env.APP_ENV !== "test")
    throw Error("Use banco isolado e APP_ENV=test");
  const db = database();
  try {
    const rows = await db.$queryRaw<{ relname: string }[]>`
      SELECT c.relname
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND NOT c.relrowsecurity
        AND c.relname <> '_prisma_migrations'
      ORDER BY c.relname`;
    assert.deepEqual(
      rows.map((row) => row.relname),
      [],
      "tabelas sem RLS: toda tabela nova precisa de ENABLE ROW LEVEL SECURITY e REVOKE na migration",
    );
  } finally {
    await db.$disconnect();
  }
});
