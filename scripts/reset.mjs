import { spawnSync } from "node:child_process";
const connection = URL.canParse(process.env.DATABASE_URL || "")
  ? new URL(process.env.DATABASE_URL)
  : null;
const local =
  connection &&
  ["localhost", "127.0.0.1", "[::1]"].includes(connection.hostname);
if (
  !local ||
  !["development", "test"].includes(process.env.APP_ENV || "development") ||
  process.env.NODE_ENV === "production" ||
  !process.argv.includes("--confirm-local-data-loss")
) {
  console.error(
    "Reset apaga todos os dados. Disponível apenas em PostgreSQL local de desenvolvimento/teste, com --confirm-local-data-loss.",
  );
  process.exit(1);
}
process.exit(
  spawnSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "reset",
      "--force",
      "--skip-seed",
    ],
    { stdio: "inherit" },
  ).status ?? 1,
);
