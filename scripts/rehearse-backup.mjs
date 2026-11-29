import { spawn } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

function testConnection(raw, label) {
  if (!raw || !URL.canParse(raw)) throw Error(`Configure ${label}.`);
  const url = new URL(raw);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !/^[a-z][a-z0-9_]*_test$/.test(database) ||
    !url.username ||
    url.search ||
    url.hash
  )
    throw Error(
      `${label} deve apontar para um banco local isolado com sufixo _test e sem parâmetros na URL.`,
    );
  return {
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port: Number(url.port || 5432),
    database,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  };
}

function runPostgres(command, args, connection) {
  const executable = process.env.POSTGRES_BIN_DIR
    ? join(process.env.POSTGRES_BIN_DIR, command)
    : command;
  // Do not pass credentials on the command line or print the native output.
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      env: {
        PATH: process.env.PATH,
        LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
        PGHOST: connection.host,
        PGPORT: String(connection.port),
        PGDATABASE: connection.database,
        PGUSER: connection.user,
        PGPASSWORD: connection.password,
        PGCONNECT_TIMEOUT: "10",
        PGSSLMODE: "disable",
      },
      stdio: ["ignore", "ignore", "ignore"],
      timeout: 120_000,
    });
    child.once("error", (error) =>
      reject(Error(`${command} indisponível (${error.code}).`)),
    );
    child.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(Error(`${command} falhou (${code ?? "interrompido"}).`)),
    );
  });
}

async function relations(client) {
  const { rows } =
    await client.query(`SELECT c.relname AS name, quote_ident(c.relname) AS identifier
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','f','S') ORDER BY c.relname`);
  return rows;
}

async function inventory(client) {
  const snapshot = new Map();
  for (const { name, identifier } of await relations(client)) {
    const {
      rows: [row],
    } = await client.query(`SELECT count(*)::int AS count,
      md5(string_agg(fingerprint, '' ORDER BY fingerprint)) AS fingerprint
      FROM (SELECT md5(to_jsonb(r)::text) AS fingerprint FROM public.${identifier} r) fingerprints`);
    snapshot.set(name, row);
  }
  return snapshot;
}

async function rehearsal() {
  if (process.env.APP_ENV !== "test")
    throw Error("Ensaio disponível somente com APP_ENV=test.");
  const source = testConnection(process.env.DATABASE_URL, "DATABASE_URL");
  const destination = testConnection(
    process.env.RESTORE_DATABASE_URL,
    "RESTORE_DATABASE_URL",
  );
  if (source.database === destination.database)
    throw Error("Origem e destino devem ter nomes distintos.");
  const original = new pg.Client(source);
  const restored = new pg.Client(destination);
  const directory = await mkdtemp(join(tmpdir(), "curso-publico-backup-"));
  const dump = join(directory, "test.dump");
  try {
    await original.connect();
    await restored.connect();
    const {
      rows: [target],
    } = await restored.query(`SELECT EXISTS (
      SELECT FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema')
      AND nspname NOT LIKE 'pg_%') AS custom_schema,
      EXISTS (SELECT FROM pg_type t JOIN pg_namespace n ON t.typnamespace=n.oid WHERE n.nspname='public') AS custom_type,
      EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid WHERE n.nspname='public') AS custom_function`);
    if (
      target.custom_schema ||
      target.custom_type ||
      target.custom_function ||
      (await relations(restored)).length
    )
      throw Error(
        "O destino exige um banco recém-criado, sem objetos de aplicação.",
      );
    const before = await inventory(original);
    if (
      !before.get("_prisma_migrations")?.count ||
      !before.get("Course")?.count
    )
      throw Error(
        "A origem de teste deve conter as migrations e cursos demonstrativos.",
      );
    await runPostgres(
      "pg_dump",
      ["--no-password", "--format=custom", "--file", dump],
      source,
    );
    await runPostgres("pg_restore", ["--list", dump], destination);
    await runPostgres(
      "pg_restore",
      [
        "--no-password",
        "--single-transaction",
        "--no-owner",
        "--no-privileges",
        "--dbname",
        destination.database,
        dump,
      ],
      destination,
    );
    const after = await inventory(restored);
    if (
      before.size !== after.size ||
      [...before].some(([name, row]) => {
        const copy = after.get(name);
        return (
          copy?.count !== row.count || copy.fingerprint !== row.fingerprint
        );
      })
    )
      throw Error(
        "A restauração diverge do conteúdo da origem. Mantenha a origem sem gravações durante o teste.",
      );
    console.log(
      JSON.stringify({
        result: "restauracao_conferida",
        tables: after.size,
        migrations: after.get("_prisma_migrations").count,
        courses: after.get("Course").count,
        bytes: (await stat(dump)).size,
      }),
    );
  } finally {
    await Promise.allSettled([original.end(), restored.end()]);
    await rm(directory, { recursive: true, force: true });
  }
}

try {
  await rehearsal();
} catch (error) {
  // Database and system failures may include connection details.
  console.error(
    error.code ? `Ensaio interrompido (${error.code}).` : error.message,
  );
  process.exitCode = 1;
}
