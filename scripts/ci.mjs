import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
if (
  process.env.APP_ENV !== "test" ||
  !new URL(
    process.env.DATABASE_URL || "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw Error("CI requer APP_ENV=test e banco exclusivo.");
const env = {
  ...process.env,
  DIRECT_URL: process.env.DATABASE_URL,
  AUTH_SECRET: randomBytes(32).toString("hex"),
  CRON_SECRET: randomBytes(32).toString("hex"),
  E2E_EMAIL: "ci@example.test",
  E2E_EDITOR_EMAIL: "editor-ci@example.test",
  E2E_PASSWORD: randomBytes(24).toString("hex"),
  APP_BASE_URL: "http://127.0.0.1:3000",
  EMAIL_PROVIDER: "demo",
  SMOKE_BASE_URL: "http://127.0.0.1:3000",
  SMOKE_EXPECTED_ENV: "test",
  SMOKE_MODE: "public",
  SMOKE_COURSE_SLUG: "introducao-a-programacao-com-python",
  SMOKE_EXPECTED_VERSION: "",
  SMOKE_VERCEL_BYPASS: "",
};
async function run(command, args) {
  const child = spawn(command, args, { env, stdio: "inherit" });
  const code = await new Promise((resolve) => child.on("exit", resolve));
  if (code !== 0) throw Error(command + " falhou");
}
let server;
try {
  for (const script of [
    "db:generate",
    "db:migrate",
    "db:seed",
    "lint",
    "typecheck",
    "test",
    "test:domain",
    "test:integration",
  ])
    await run("npm", ["run", script]);
  await new Promise((resolve, reject) => {
    const bootstrap = spawn(
      "npm",
      ["run", "create-admin", "--", "--role=EDITOR"],
      {
        env: { ...env, ADMIN_BOOTSTRAP_EMAIL: env.E2E_EDITOR_EMAIL },
        stdio: ["pipe", "inherit", "inherit"],
      },
    );
    bootstrap.once("error", reject);
    bootstrap.once("exit", (code) =>
      code === 0 ? resolve() : reject(Error("Bootstrap editorial falhou")),
    );
    bootstrap.stdin.end(env.E2E_PASSWORD + "\n");
  });
  await run("node", ["--import", "tsx", "tests/prepare.ts"]);
  await run("npm", ["run", "build"]);
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3000",
    ],
    { env, stdio: "inherit" },
  );
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      ready = (await fetch("http://127.0.0.1:3000/api/health/")).ok;
      if (ready) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) throw Error("Servidor não ficou saudável.");
  await run("npm", ["run", "smoke:check"]);
  await run("npm", ["run", "test:e2e"]);
  await run("npm", ["run", "security:scan"]);
  await run("npm", ["audit", "--audit-level=high"]);
} finally {
  server?.kill("SIGTERM");
}
