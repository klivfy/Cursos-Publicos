import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalog, matches } from "../public/js/catalog.js";
import { cleanQuery, searchWords } from "../public/js/catalog-query.js";
import { detail, editorial } from "../public/js/pages.js";
import { privacyNotice } from "../public/js/privacy.js";
import { shell } from "../public/js/shell.js";
import { gateUntilReady, status } from "../public/js/ui.js";
const data = JSON.parse(
  readFileSync(new URL("../public/cursos.json", import.meta.url)),
);
test("24 slugs únicos e seis situações", () => {
  assert.equal(data.length, 24);
  assert.equal(new Set(data.map((c) => c.slug)).size, 24);
  assert.equal(new Set(data.map((c) => c.status)).size, 6);
});
test("sorteio não corresponde ao filtro sem seleção", () => {
  for (const c of data.filter((c) => c.entry === "Seleção por sorteio"))
    assert.equal(matches(c, "entry", "Sem seleção"), false);
});
test("inscrições abertas excluem encerrados e futuros", () => {
  for (const status of ["Encerrado", "Abre em breve", "Informação a confirmar"])
    assert.equal(matches({ status }, "status", "Inscrições abertas"), false);
});
test("canais da Klivfy só aparecem conforme sua ativação", () => {
  const support = /href="https:\/\/klivfy\.com\/pt-BR\/suporte"/;
  const mail = /href="mailto:contato@klivfy\.com"/;
  const inactive = { showDemoContact: false };
  const active = {
    ...inactive,
    institutionalContactEnabled: true,
    supportEnabled: true,
  };
  const footer = shell("termos", [], "", "production");
  assert.match(footer, /68\.027\.889\/0001-34/);
  assert.doesNotMatch(footer, support);
  assert.match(shell("termos", [], "", "production", true), support);

  const institutionalPage = editorial("para-instituicoes", [], false, inactive);
  assert.doesNotMatch(institutionalPage, mail);
  assert.doesNotMatch(institutionalPage, /data-form="contato"/);
  const enabledPage = editorial("para-instituicoes", [], false, active);
  assert.match(enabledPage, mail);
  assert.match(enabledPage, support);
  assert.doesNotMatch(enabledPage, /data-form="contato"/);
  assert.doesNotMatch(
    privacyNotice(null, false, null, {
      ...inactive,
      alertsEnabled: false,
    }),
    /mailto:|formulário institucional de demonstração/,
  );
});
test("consulta ignora parâmetros desconhecidos e valores inválidos", () => {
  const clean = cleanQuery(
    new URLSearchParams("utm_source=x&p=0&sort=foo&hours=abc&mode=On-line&q=a%00b"),
  );
  assert.equal(clean.toString(), "q=ab&mode=On-line");
  const page = catalog(data, [], "?utm_source=whatsapp");
  assert.doesNotMatch(page, /whatsapp/);
  assert.match(page, /Filtros \(0\)/);
});
test("busca separa palavras e ignora as que não restringem", () => {
  assert.deepEqual(searchWords("Curso de Programação, com Python"), ["programação", "python"]);
  assert.deepEqual(searchWords("cursos"), []);
});
test("ficha sem inscrição aberta leva ao site da instituição", () => {
  const course = { ...data[0], url: "https://example.test/curso", status: "Informação a confirmar" };
  const panel = (c) => detail(c, [], []).match(/<aside.*?<\/aside>/s)[0];
  assert.match(panel(course), /href="https:\/\/example\.test\/curso">Conferir no site da instituição/);
  assert.doesNotMatch(panel({ ...course, url: "" }), /<a /);
});
test("links de alertas só aparecem com o recurso ligado", () => {
  assert.doesNotMatch(shell("", [], "", "production"), /href="\/alertas\/"/);
  assert.match(
    shell("", [], "", "test", false, true, true),
    /href="\/alertas\/"/,
  );
});
test("ficha omite relacionados vazios e descreve a falta de escolaridade mínima", () => {
  const course = { ...data[0], education: "Sem escolaridade mínima" };
  const page = detail(course, [course], []);
  assert.doesNotMatch(page, /Cursos relacionados/);
  assert.match(page, /Não há escolaridade mínima\./);
  assert.doesNotMatch(page, /mínima: sem/);
});
test("filtros do servidor mostram contagem e desativam opção vazia", () => {
  const server = {
    total: 0,
    page: 1,
    facets: [
      { key: "mode", value: "On-line", count: 4 },
      { key: "status", value: "Inscrições abertas", count: 1 },
      { key: "status", value: "Fluxo contínuo", count: 2 },
    ],
  };
  const html = catalog([], [], "", server);
  assert.match(html, /value="On-line" >On-line <small>\(4\)/);
  assert.match(html, /value="Presencial"  disabled>Presencial <small>\(0\)/);
  assert.match(html, /value="Inscrições abertas" >Inscrições abertas <small>\(3\)/);
  assert.match(
    catalog([], [], "?mode=Presencial", server),
    /value="Presencial" checked>/,
  );
});
test("lista de espera e suspenso não usam a cor de inscrição aberta", () => {
  assert.match(status({ status: "Lista de espera" }), /status s6/);
  assert.match(status({ status: "Suspenso" }), /status s7/);
});
test("a ficha oferece compartilhar, desabilitado até o script assumir", () => {
  const course = {
    slug: "a", title: "A", institution: "I", sigla: "I", area: "Dados", mode: "On-line",
    city: "-", status: "Fluxo contínuo", entry: "Sem seleção", education: "Não informada",
    deadline: "Sem prazo final", url: "https://example.test/", verified: "01/01/2026",
  };
  assert.match(gateUntilReady(detail(course, [], [])), /<button disabled data-js-only class="outline" data-share>/);
});
