import { runtimeDatabaseUrl } from "../src/lib/database";
import test from "node:test";
import assert from "node:assert/strict";
import {
  admissionLabel,
  registrationStatus,
  publicationErrors,
  publicationIssues,
  type Eligibility,
} from "../src/modules/courses/rules";
import { fromBrasiliaInput, toBrasiliaInput } from "../src/modules/editorial/labels";
import { courseArt } from "../src/modules/courses/presentation";
const course: Eligibility = {
  free: true,
  officialUrl: "https://www.escolavirtual.gov.br/curso/1",
  institutionId: "test",
  title: "Curso de teste",
  modality: "ONLINE",
  admissionMethod: "NONE",
  admissionAssessment: false,
  lottery: false,
  certificate: true,
  certificateFree: true,
  demo: false,
  evidenceExcerpt: "Exemplo",
  verifiedAt: new Date("2026-11-26Z"),
  sourceId: "test",
  editorialStatus: "APPROVED",
};
test("sorteio prevalece sobre método inconsistente", () =>
  assert.equal(
    admissionLabel({ ...course, lottery: true }),
    "Seleção por sorteio",
  ));
test("sem seleção exige três condições", () => {
  assert.equal(admissionLabel(course), "Sem seleção");
  assert.notEqual(
    admissionLabel({ ...course, admissionAssessment: null }),
    "Sem seleção",
  );
});
test("ordem de inscrição", () =>
  assert.equal(
    admissionLabel({ ...course, admissionMethod: "FIRST_COME" }),
    "Ordem de inscrição",
  ));
test("publicação exige gratuidade, evidência e aprovação", () => {
  assert.deepEqual(publicationErrors(course), []);
  for (const patch of [
    { free: null },
    { free: false },
    { evidenceExcerpt: null },
    { editorialStatus: "IN_REVIEW" },
    { officialUrl: "javascript:alert(1)" },
    { admissionMethod: "TEST" as const },
    { certificate: null },
    { certificateFree: null },
    { certificateFree: false },
  ])
    assert.ok(publicationErrors({ ...course, ...patch }).length);
});
test("a conferência identifica o campo pendente antes da decisão editorial", () => {
  const draft = { ...course, editorialStatus: "IN_REVIEW", certificateFree: false };
  assert.deepEqual(
    publicationIssues(draft, { requireApproval: false }).map(({ field }) => field),
    ["certificateFee"],
  );
  assert.deepEqual(
    publicationIssues({ ...course, verifiedAt: new Date("2026-12-02Z") }, {
      now: new Date("2026-12-01Z"),
    }).map(({ field }) => field),
    ["verifiedAt"],
  );
});
test("últimas 48 horas e encerramento usam relógio explícito", () => {
  const row = {
    registrationStatus: "OPEN" as const,
    continuousEnrollment: false,
    registrationEnd: new Date("2026-11-28T00:00Z"),
  };
  assert.equal(
    registrationStatus(row, new Date("2026-11-26T00:00Z")),
    "CLOSING_SOON",
  );
  assert.equal(
    registrationStatus(row, new Date("2026-11-28T00:00Z")),
    "CLOSED",
  );
});
test("fluxo contínuo e suspensão", () => {
  const row = {
    registrationStatus: "OPEN" as const,
    continuousEnrollment: true,
    registrationEnd: null,
  };
  assert.equal(registrationStatus(row), "CONTINUOUS");
  assert.equal(
    registrationStatus({ ...row, registrationStatus: "SUSPENDED" }),
    "SUSPENDED",
  );
});

test("avaliação final durante o curso não impede ingresso sem seleção", () => {
  const assessed = { ...course, courseAssessmentType: "FINAL_EXAM" };
  assert.deepEqual(publicationErrors(assessed), []);
  assert.equal(admissionLabel(assessed), "Sem seleção");
});
test("ingresso ambíguo e datas invertidas exigem revisão", () => {
  assert.ok(
    publicationErrors({ ...course, admissionMethod: "UNKNOWN" }).length,
  );
  assert.ok(
    publicationErrors({
      ...course,
      registrationStart: new Date("2026-12-20Z"),
      registrationEnd: new Date("2026-12-01Z"),
    }).length,
  );
});

test("Supavisor usa transações na Vercel e preserva conexões locais", () => {
  const password = "p%40ss";
  const session = `postgresql://test.example:${password}@aws-0-us-west-2.pooler.supabase.com:5432/postgres?sslmode=require`;
  const runtime = new URL(runtimeDatabaseUrl(session, true));
  assert.equal(runtime.port, "6543");
  assert.equal(runtime.username, "test.example");
  assert.equal(runtime.password, password);
  assert.equal(runtime.searchParams.get("sslmode"), "require");
  assert.equal(runtime.searchParams.get("pgbouncer"), "true");
  assert.equal(runtime.searchParams.get("connection_limit"), "2");
  const configured = new URL(runtimeDatabaseUrl(session.replace(":5432", ":6543") + "&connection_limit=1", true));
  assert.equal(configured.searchParams.get("connection_limit"), "1");
  assert.equal(runtimeDatabaseUrl(session, false), session);
  const local = "postgresql://localhost:5432/curso_publico_test";
  assert.equal(runtimeDatabaseUrl(local, true), local);
});

test("Neon limita conexões na Vercel e preserva o endereço direto", () => {
  const password = "p%40ss";
  const pooled = `postgresql://test.example:${password}@ep-teste-123-pooler.c-2.us-east-1.aws.neon.tech/curso_publico?sslmode=require`;
  const runtime = new URL(runtimeDatabaseUrl(pooled, true));
  assert.equal(runtime.hostname, "ep-teste-123-pooler.c-2.us-east-1.aws.neon.tech");
  assert.equal(runtime.password, password);
  assert.equal(runtime.searchParams.get("sslmode"), "require");
  assert.equal(runtime.searchParams.get("connection_limit"), "5");
  assert.equal(runtime.searchParams.get("connect_timeout"), "15");
  const configured = new URL(runtimeDatabaseUrl(pooled + "&connection_limit=1", true));
  assert.equal(configured.searchParams.get("connection_limit"), "1");
  assert.equal(runtimeDatabaseUrl(pooled, false), pooled);
  const direct = pooled.replace("-pooler", "");
  assert.equal(runtimeDatabaseUrl(direct, true), direct);
});

test("campos de data do painel usam o horário de Brasília", () => {
  const end = new Date("2026-12-01T02:59:00Z");
  assert.equal(toBrasiliaInput(end), "2026-11-30T23:59");
  assert.equal(fromBrasiliaInput("2026-11-30T23:59").toISOString(), end.toISOString());
  // Antes de 2019 havia horário de verão.
  assert.equal(fromBrasiliaInput("2018-12-01T12:00").toISOString(), "2018-12-01T14:00:00.000Z");
});

test("área sem desenho próprio recebe a ilustração neutra", () => {
  assert.equal(courseArt("Tecnologia"), 0);
  assert.equal(courseArt("Idiomas"), 5);
  assert.equal(courseArt("Direito e Justiça"), 6);
});
