import test from "node:test";
import assert from "node:assert/strict";
import {
  admissionLabel,
  registrationStatus,
  publicationErrors,
  publicationIssues,
  type Eligibility,
} from "../src/modules/courses/rules";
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
