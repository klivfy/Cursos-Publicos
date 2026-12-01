import test from "node:test";
import assert from "node:assert/strict";
import { duplicateScore } from "../src/modules/duplicates/rules";
import { changeType } from "../src/modules/imports/service";
const base = {
  sourceId: "a",
  externalId: "1",
  institutionId: "a",
  title: "Introdução à programação Python",
  workloadHours: 40,
  modality: "ONLINE",
  courseStart: new Date("2026-11-26Z"),
};
test("duplicatas: identidade, variação de título, instituições, edições e modalidades", () => {
  assert.equal(duplicateScore(base, base).score, 100);
  assert.ok(
    duplicateScore(base, {
      ...base,
      externalId: "2",
      title: "Introducao a programacao Python",
    }).score >= 70,
  );
  assert.ok(
    duplicateScore(base, {
      ...base,
      sourceId: "b",
      externalId: "2",
      institutionId: "b",
    }).score < 70,
  );
  assert.ok(
    duplicateScore(base, {
      ...base,
      externalId: "2",
      courseStart: new Date("2027-11-26Z"),
    }).score < 70,
  );
  assert.ok(
    duplicateScore(base, { ...base, externalId: "2", modality: "IN_PERSON" })
      .score < 70,
  );
});
test("ofertas em idiomas confirmados diferentes não geram sugestão", () => {
  assert.equal(duplicateScore(
    { ...base, languageCode: "pt" },
    { ...base, externalId: "2", languageCode: "es" },
  ).score, 0);
});
test("classificação de mudanças críticas e não críticas", () => {
  assert.equal(changeType({ title: "a" }, { title: "a" }), "NONE");
  assert.equal(
    changeType({ description: "a" }, { description: "b" }),
    "NON_CRITICAL",
  );
  assert.equal(changeType({ free: true }, { free: false }), "CRITICAL");
  assert.equal(
    changeType(
      { registrationStatus: "OPEN" },
      { registrationStatus: "CLOSED" },
    ),
    "COURSE_CLOSED",
  );
  assert.equal(
    changeType(
      { registrationStatus: "CLOSED" },
      { registrationStatus: "OPEN" },
    ),
    "COURSE_REOPENED",
  );
});
