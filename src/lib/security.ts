import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { database } from "./database";
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32)
    throw new Error("Configure AUTH_SECRET com pelo menos 32 caracteres.");
  return value;
}
export const token = () => randomBytes(32).toString("hex");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const fingerprint = (value: string) =>
  createHmac("sha256", secret()).update(value).digest("hex");
export function csrf(sessionToken: string) {
  return fingerprint("csrf:" + sessionToken);
}
export function requireCsrf(sessionToken: string, value: unknown) {
  const expected = csrf(sessionToken);
  if (
    typeof value !== "string" ||
    !/^([a-f0-9]{64})$/.test(value) ||
    !timingSafeEqual(Buffer.from(value), Buffer.from(expected))
  )
    throw new AppError(
      403,
      "A sessão do formulário expirou. Recarregue a página.",
    );
}
export function requireOrigin(request: Request) {
  const expected = new URL(process.env.APP_BASE_URL || "http://localhost:3000")
    .origin;
  if (request.headers.get("origin") !== expected)
    throw new AppError(403, "Origem da solicitação não permitida.");
  if (request.headers.get("sec-fetch-site") === "cross-site")
    throw new AppError(403, "Origem da solicitação não permitida.");
}
export async function jsonBody(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError(415, "Envie dados no formato JSON.");
  const reader = request.body?.getReader();
  if (!reader) throw new AppError(400, "Dados obrigatórios.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel();
      throw new AppError(413, "Mensagem muito extensa.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new AppError(400, "Dados inválidos.");
  }
}
export async function rateLimit(
  scope: string,
  identity: string,
  limit: number,
  seconds = 600,
) {
  const key = fingerprint(scope + ":" + identity);
  const rows = await database().$queryRaw<{ count: number }[]>`
 INSERT INTO "RateLimit" ("key","count","expiresAt") VALUES (${key},1,NOW()+${seconds}*INTERVAL '1 second')
 ON CONFLICT ("key") DO UPDATE SET "count"=CASE WHEN "RateLimit"."expiresAt"<NOW() THEN 1 ELSE "RateLimit"."count"+1 END,
 "expiresAt"=CASE WHEN "RateLimit"."expiresAt"<NOW() THEN NOW()+${seconds}*INTERVAL '1 second' ELSE "RateLimit"."expiresAt" END
 RETURNING "count"`;
  if (rows[0].count > limit)
    throw new AppError(429, "Muitas tentativas. Aguarde alguns minutos.");
}
export function requestIdentity(request: Request) {
  // Only consume a proxy-supplied address when the operator explicitly trusts that proxy.
  return process.env.TRUST_PROXY === "true"
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
    : "shared";
}
export function logEvent(
  event: string,
  details: Record<string, string | number | boolean> = {},
) {
  console.log(
    JSON.stringify({ event, ...details, at: new Date().toISOString() }),
  );
}
