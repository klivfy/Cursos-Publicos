import assert from "node:assert/strict";

const origin = new URL(process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000");
const release = process.env.SMOKE_MODE === "release";
const worker = "/api/internal/editorial-batches/";
const redirects = [303, 307, 308];
const env = process.env;
const protectedProbe = release || Boolean(env.SMOKE_VERCEL_BYPASS);

async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  if (env.SMOKE_VERCEL_BYPASS) headers.set("x-vercel-protection-bypass", env.SMOKE_VERCEL_BYPASS);
  return fetch(new URL(path, origin), { ...options, headers, redirect: "manual", signal: AbortSignal.timeout(10000) });
}

async function page(path, session) {
  const response = await request(path, session ? { headers: { Cookie: session } } : {});
  assert.equal(response.status, 200, `${path} indisponível`);
  assert.match(await response.text(), /<h1[\s>]/i, `${path} sem título principal`);
  return response.headers;
}

async function redirect(path, target) {
  const response = await request(path);
  assert.ok(redirects.includes(response.status), `${path} anônimo sem redirecionamento`);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, target);
}

function secrets() {
  for (const key of ["SMOKE_ADMIN_SESSION", "SMOKE_ACCOUNT_SESSION"])
    assert.ok(/^[a-f0-9]{64}$/.test(env[key] || ""), `Configure ${key} com uma sessão efêmera.`);
  assert.ok(env.CRON_SECRET?.length >= 32 && !/[\r\n]/.test(env.CRON_SECRET), "Configure CRON_SECRET.");
  assert.ok(env.SMOKE_COURSE_SLUG && env.SMOKE_EXPECTED_VERSION && env.SMOKE_EXPECTED_ENV,
    "O modo release exige slug público, versão e ambiente esperados.");
}

try {
  assert.ok(["http:", "https:"].includes(origin.protocol) && !origin.username && !origin.password &&
    origin.pathname === "/" && !origin.search && !origin.hash, "SMOKE_BASE_URL deve conter apenas a origem HTTP(S).");
  if (protectedProbe)
    assert.ok(origin.protocol === "https:" || ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname),
      "Segredos exigem HTTPS ou loopback.");
  if (release) secrets();

  const health = await request("/api/health/");
  assert.equal(health.status, 200, "Healthcheck indisponível");
  const status = await health.json();
  assert.equal(status.status, "ok", "Banco indisponível");
  assert.equal(status.database, "ok", "Estado do banco ausente");
  assert.ok(status.version && status.environment, "Versão ou ambiente ausente");
  if (env.SMOKE_EXPECTED_ENV)
    assert.ok(status.environment === env.SMOKE_EXPECTED_ENV, "Ambiente divergente");
  if (env.SMOKE_EXPECTED_VERSION)
    assert.ok(status.version === env.SMOKE_EXPECTED_VERSION, "Versão divergente");

  await Promise.all([
    page("/"), page("/cursos/"), page("/admin/login/"), page("/conta/login/"),
    redirect("/admin/", "/admin/login/"), redirect("/conta/", "/conta/login/"),
  ]);
  const courses = await request("/api/courses/");
  assert.equal(courses.status, 200, "API de cursos indisponível");
  const catalog = await courses.json();
  assert.ok(Array.isArray(catalog.items) && Number.isInteger(catalog.total), "Resposta do catálogo inválida");
  const slug = env.SMOKE_COURSE_SLUG || catalog.items[0]?.slug;
  if (slug) {
    assert.ok(/^[a-z0-9-]{1,250}$/.test(slug), "Slug inválido para o teste de detalhe.");
    await page(`/cursos/${slug}/`);
    const detail = await request(`/api/courses/${slug}/`);
    assert.equal(detail.status, 200, "API de detalhe indisponível");
    assert.ok((await detail.json()).items?.[0]?.slug === slug, "Detalhe retornou outra oferta");
  } else {
    console.log("Detalhe não exercitado: o catálogo retornou sem ofertas e nenhum slug foi indicado.");
  }
  if (release) {
    const admin = "cp_session=" + env.SMOKE_ADMIN_SESSION;
    const account = "cp_public_session=" + env.SMOKE_ACCOUNT_SESSION;
    const adminHeaders = await page("/admin/", admin);
    const accountHeaders = await page("/conta/seguranca/", account);
    assert.match(adminHeaders.get("cache-control") || "", /no-store/i, "Cache do painel");
    assert.match(accountHeaders.get("cache-control") || "", /no-store/i, "Cache da conta");
    assert.match(accountHeaders.get("x-robots-tag") || "", /noindex/i, "Indexação da conta");
    const profile = await request("/api/conta/perfil/", { headers: { Cookie: account } });
    assert.equal(profile.status, 200, "API de perfil autenticada");
    assert.equal((await request(worker, { method: "HEAD" })).status, 401, "Executor acessível anonimamente");
    const ready = await request(worker, { method: "HEAD", headers: { Authorization: "Bearer " + env.CRON_SECRET } });
    assert.equal(ready.status, 204, "Executor indisponível");
    assert.equal(ready.headers.get("x-editorial-worker"), "ready", "Cabeçalho de disponibilidade ausente");
  }
  console.log(`Smoke ${release ? "de release" : "público"} passou em ${origin.origin} (ambiente ${status.environment}, versão ${status.version}).`);
} catch (error) {
  console.error("Smoke check falhou:", error instanceof assert.AssertionError ? error.message : "Conexão ou resposta inválida.");
  process.exitCode = 1;
}
