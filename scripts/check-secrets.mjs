import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const paths = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const patterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:ghp_|github_pat_)[A-Za-z0-9_]{30,}/,
  /\bAKIA[A-Z0-9]{16}\b/,
  /postgres(?:ql)?:\/\/[^:\s]+:[^$\s/{][^\s/]+@/,
];
let failed = false;
for (const path of paths) {
  if (/\.(png|jpe?g|woff2|zip|bundle|svg)$/.test(path)) continue;
  const value = readFileSync(path, "utf8");
  if (patterns.some((pattern) => pattern.test(value))) {
    console.error("Possível segredo em " + path + " (valor omitido).");
    failed = true;
  }
}
if (failed) process.exit(1);
console.log(
  "Varredura básica: nenhuma assinatura de segredo encontrada nos arquivos versionáveis. Não substitui revisão independente.",
);
