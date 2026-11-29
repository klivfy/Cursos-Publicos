import assert from "node:assert/strict";

const host = new URL(process.env.STAGING_CHECK_URL || "http://127.0.0.1:3100");
const origin = new URL(process.env.APP_BASE_URL || "http://localhost");
if (
  process.env.APP_ENV !== "staging" ||
  origin.protocol !== "https:" ||
  host.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(host.hostname) ||
  host.username ||
  host.password ||
  host.pathname !== "/" ||
  host.search ||
  host.hash ||
  origin.username ||
  origin.password ||
  origin.pathname !== "/" ||
  origin.search ||
  origin.hash
)
  throw Error(
    "O ensaio requer APP_ENV=staging, servidor em loopback e APP_BASE_URL HTTPS.",
  );
const email = process.env.STAGING_TEST_EMAIL;
const password = process.env.STAGING_TEST_PASSWORD;
if (!email || !password) throw Error("Configure a conta sintética de teste.");

function request(path, options = {}) {
  return fetch(new URL(path, host), {
    ...options,
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
}
async function verify() {
  const health = await request("/api/health/");
  assert.ok(health.ok, "Healthcheck");
  const home = await request("/");
  assert.ok(
    home.ok && (home.headers.get("x-robots-tag") || "").includes("noindex"),
    "Cabeçalho noindex",
  );
  assert.ok(
    (await home.text()).includes("Ambiente de homologação"),
    "Aviso de homologação",
  );
  assert.ok(
    /^Disallow: \/\s*$/m.test(await (await request("/robots.txt")).text()),
    "Robots",
  );
  const admin = await request("/admin/");
  const location = admin.headers.get("location");
  assert.ok(
    [303, 307, 308].includes(admin.status) &&
      location &&
      new URL(location, origin).pathname === "/admin/login/",
    "Bloqueio de administração anônima",
  );
  const login = (requestOrigin) =>
    request("/api/auth/login/", {
      method: "POST",
      headers: { origin: requestOrigin, "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  assert.equal(
    (await login("https://origem-invalida.example.test")).status,
    403,
    "Origem divergente",
  );
  const session = await login(origin.origin);
  assert.equal(session.status, 200, "Autenticação do usuário de teste");
  const cookie = session.headers.get("set-cookie") || "";
  assert.ok(
    /\bSecure\b/.test(cookie) &&
      /\bHttpOnly\b/.test(cookie) &&
      /SameSite=Strict/i.test(cookie),
    "Atributos seguros do cookie",
  );
  console.log(
    "Aplicação em modo staging: healthcheck, aviso, noindex, robots, acesso anônimo, origem e atributos do cookie conferidos.",
  );
}
try {
  await verify();
} catch (error) {
  console.error(
    error instanceof assert.AssertionError
      ? error.message
      : "Falha na conexão com o servidor local de homologação.",
  );
  process.exitCode = 1;
}
