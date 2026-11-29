import assert from "node:assert/strict";

const origin = new URL(process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000");
if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password ||
    origin.pathname !== "/" || origin.search || origin.hash)
  throw Error("SMOKE_BASE_URL deve conter apenas a origem HTTP(S).");

async function request(path) {
  return fetch(new URL(path, origin), {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
}

try {
  const health = await request("/api/health/");
  assert.equal(health.status, 200, "Healthcheck indisponível");
  const status = await health.json();
  assert.equal(status.status, "ok", "Banco indisponível");
  assert.equal(status.database, "ok", "Estado do banco ausente");
  assert.ok(status.version && status.environment, "Versão ou ambiente ausente");
  if (process.env.SMOKE_EXPECTED_ENV)
    assert.equal(status.environment, process.env.SMOKE_EXPECTED_ENV, "Ambiente divergente");
  if (process.env.SMOKE_EXPECTED_VERSION)
    assert.equal(status.version, process.env.SMOKE_EXPECTED_VERSION, "Versão divergente");

  for (const path of ["/", "/cursos/", "/admin/login/"]) {
    const response = await request(path);
    assert.equal(response.status, 200, `${path} indisponível`);
    assert.match(await response.text(), /<h1[\s>]/i, `${path} sem título principal`);
  }
  const courses = await request("/api/courses/");
  assert.equal(courses.status, 200, "API de cursos indisponível");
  const catalog = await courses.json();
  assert.ok(Array.isArray(catalog.items) && Number.isInteger(catalog.total), "Resposta do catálogo inválida");
  const admin = await request("/admin/");
  assert.ok([303, 307, 308].includes(admin.status), "Administração anônima não redirecionada");
  assert.equal(new URL(admin.headers.get("location"), origin).pathname, "/admin/login/");
  console.log(`Smoke checks passaram em ${origin.origin} (ambiente ${status.environment}, versão ${status.version}).`);
} catch (error) {
  console.error("Smoke check falhou:", error.message);
  process.exitCode = 1;
}
