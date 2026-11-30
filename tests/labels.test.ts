import assert from "node:assert/strict";
import test from "node:test";
import { Role } from "@prisma/client";
import {
  formatDateTime,
  importStatusLabels,
  label,
  roleLabels,
} from "../src/modules/editorial/labels";

test("todo papel administrativo tem rótulo em português", () => {
  for (const role of Object.values(Role))
    assert.notEqual(roleLabels[role], undefined, role);
  assert.equal(label(roleLabels, "ADMIN"), "Administrador");
});

test("status de importação nunca aparece cru", () => {
  for (const status of [
    "RUNNING",
    "SUCCEEDED",
    "PARTIALLY_SUCCEEDED",
    "FAILED",
  ])
    assert.notEqual(label(importStatusLabels, status), status);
  assert.equal(label(importStatusLabels, "SUCCEEDED"), "Concluída");
});

test("valor desconhecido volta como chegou, sem quebrar a tela", () => {
  assert.equal(label(roleLabels, "NOVO_PAPEL"), "NOVO_PAPEL");
});

test("data usa o fuso de São Paulo e formato brasileiro", () => {
  const text = formatDateTime(new Date("2026-11-28T15:55:00.162Z"));
  assert.match(text, /28\/11\/2026/);
  assert.match(text, /12:55/);
  assert.doesNotMatch(text, /[TZ]/);
});

test("a data muda de dia ao converter para o fuso local", () => {
  const text = formatDateTime(new Date("2026-11-29T01:30:00Z"));
  assert.match(text, /28\/11\/2026/);
  assert.match(text, /22:30/);
});
