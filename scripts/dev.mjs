import { spawn } from "node:child_process";
const args = process.argv
  .slice(2)
  .filter((value) => value !== "--strictPort")
  .map((value) => (value === "--host" ? "--hostname" : value));
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", ...args],
  { stdio: "inherit" },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
