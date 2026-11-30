import assert from "node:assert/strict";
import test from "node:test";
import { gateUntilReady } from "../public/js/ui.js";

test("coração e botões que abrem diálogo saem desabilitados do servidor", () => {
  const html =
    '<button class="fav" data-fav="curso-a" aria-pressed="false">x</button>' +
    '<button class="menub" aria-label="Abrir menu" data-open="menu">m</button>';
  const out = gateUntilReady(html);
  assert.equal((out.match(/<button disabled data-js-only/g) || []).length, 2);
  assert.match(out, /data-fav="curso-a"/);
});

test("botão sem dependência de JS não é afetado", () => {
  const html = '<button type="submit" class="btn">Buscar</button>';
  assert.equal(gateUntilReady(html), html);
});

test("botão já marcado não recebe o atributo duas vezes", () => {
  const html =
    '<button class="outline" data-open="drawer" disabled data-js-only>F</button>';
  assert.equal(gateUntilReady(html), html);
});

test("link com data-open não é tocado, só botões", () => {
  const html = '<a href="/x/" data-open="x">l</a>';
  assert.equal(gateUntilReady(html), html);
});
