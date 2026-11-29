import { hash } from "@node-rs/argon2";
import { database } from "../src/lib/database";
import { z } from "zod";
import { createInterface } from "node:readline/promises";
const email = z.email().parse(process.env.ADMIN_BOOTSTRAP_EMAIL);
const role = z
  .enum(["OPERATOR", "EDITOR", "ADMIN"])
  .parse(
    process.argv.find((arg) => arg.startsWith("--role="))?.slice(7) || "ADMIN",
  );
if (process.stdin.isTTY) {
  console.error(
    "Forneça a senha por stdin a partir de um gerenciador de segredos; nunca como argumento.",
  );
  process.exit(1);
}
const reader = createInterface({ input: process.stdin });
const password = z
  .string()
  .min(14)
  .max(128)
  .parse((await reader[Symbol.asyncIterator]().next()).value);
reader.close();
const passwordHash = await hash(password, {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});
await database().administrativeUser.create({
  data: {
    email: email.toLowerCase(),
    name: "Administrador",
    passwordHash,
    role,
  },
});
console.log("Usuário administrativo criado com papel " + role + ".");
await database().$disconnect();
