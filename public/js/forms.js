import { select, esc, icon } from "./ui.js";
import { demoConsentText, demoConsentVersion } from "./privacy.js";
export function alerts(data, full = false) {
  const interest =
    new URLSearchParams(globalThis.location?.search || "").get("tema") || "";
  return `<form method="dialog" data-form="alerta" class="formgrid" novalidate><label>Assunto de interesse<input name="tema" value="${esc(interest)}" placeholder="Ex.: tecnologia" required></label>${select("mode", "Modalidade", ["Todas", "On-line", "Presencial", "Híbrido"])}${select("uf", "Estado", ["Todos", "Nacional", ..."AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ")])}${full ? select("inst", "Instituição", ["Todas", ...new Set(data.map((c) => c.institution))]) + select("entry", "Forma de ingresso", ["Todas", "Sem seleção", "Ordem de inscrição", "Seleção por sorteio"]) + select("max", "Carga horária máxima", ["Qualquer duração", "20 horas", "40 horas", "60 horas"]) + select("freq", "Frequência", ["Resumo semanal", "Assim que surgir", "Resumo quinzenal"]) + '<label class="check"><input type="checkbox" name="cert">Somente com certificado</label>' : ""}<label>E-mail<input name="email" type="email" required placeholder="nome@example.test"></label><p class="full">Use apenas dados fictícios e um endereço terminado em @example.test. O teste registra o aceite e as preferências. <a href="/privacidade/">Consulte o aviso de privacidade</a>.</p>${full ? '<p class="preview full" data-preview aria-live="polite"></p>' : ""}<label class="check full"><input type="checkbox" name="consent" required>${demoConsentText}</label><p class="formmsg full" aria-live="polite"></p><button class="btn">${icon("bell")} Criar alerta</button></form>`;
}
export function contact(report = false, courseId = "") {
  return `<form method="dialog" data-form="${report ? "relato" : "contato"}" class="formgrid" novalidate>${report ? `<input type="hidden" name="courseId" value="${esc(courseId)}">${select("category", "Categoria", ["Informação desatualizada", "Link quebrado", "Requisito incorreto", "Inscrições encerradas", "Curso duplicado", "Outro"])}<label class="honeypot" aria-hidden="true">Não preencha<input name="website" tabindex="-1" autocomplete="off"></label>` : ""}${!report ? '<label>Nome da instituição<input name="instituicao" required></label><label>E-mail institucional<input type="email" name="email" required></label>' : ""}<label class="full">${report ? "Qual informação precisa de correção?" : "Mensagem"}<textarea name="mensagem" ${report ? 'maxlength="500"' : "required"} rows="4"></textarea></label>${report ? '<p class="full">O texto é opcional. Informe somente fatos sobre o curso. Evite nome, documentos, e-mail, telefone ou dados sensíveis. <a href="/privacidade/">Privacidade e direitos</a>.</p>' : ""}<p class="formmsg full" aria-live="polite"></p><button class="btn">Enviar ${report ? "relato" : "mensagem"}</button></form>`;
}
export function bindForms() {
  for (const f of document.querySelectorAll("[data-form]")) {
    const p = f.querySelector("[data-preview]");
    function preview() {
      if (!p) return;
      const d = new FormData(f),
        v = (k) => d.get(k);
      p.textContent =
        "Prévia · " +
        (v("freq") === "Assim que surgir"
          ? "Aviso assim que surgir um curso"
          : v("freq")) +
        " de cursos" +
        (v("mode") === "Todas" ? "" : " " + v("mode").toLowerCase()) +
        (v("tema") ? " sobre " + v("tema") : "") +
        (v("uf") === "Todos" ? "" : " em " + v("uf")) +
        (v("inst") === "Todas" ? "" : " de " + v("inst")) +
        (v("entry") === "Todas" ? "" : ", " + v("entry").toLowerCase()) +
        (v("max") === "Qualquer duração" ? "" : ", com até " + v("max")) +
        (v("cert") ? " e com certificado" : "") +
        ".";
    }
    preview();
    f.oninput = preview;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = f.querySelector(".formmsg");
      f.querySelectorAll("[aria-invalid]").forEach((el) => {
        el.removeAttribute("aria-invalid");
        el.removeAttribute("aria-describedby");
      });
      const invalid = f.querySelector(":invalid");
      if (invalid) {
        msg.textContent =
          invalid.type === "email"
            ? "Digite um endereço de teste no formato nome@example.test."
            : invalid.type === "checkbox"
              ? "Marque a opção de consentimento para criar o alerta."
              : "Preencha o campo " +
                invalid.closest("label").textContent.trim() +
                ".";
        msg.className = "formmsg full error";
        invalid.setAttribute("aria-invalid", "true");
        msg.id = "erro-" + f.dataset.form;
        invalid.setAttribute("aria-describedby", msg.id);
        invalid.focus();
        return;
      }
      if (f.dataset.form === "contato") {
        msg.textContent =
          "Demonstração: nenhuma mensagem foi enviada ou armazenada.";
        return;
      }
      const d = new FormData(f),
        v = (k) => String(d.get(k) || ""),
        submit = f.querySelector("button[type=submit],button.btn");
      const categories = {
        "Informação desatualizada": "OUTDATED",
        "Link quebrado": "BROKEN_LINK",
        "Requisito incorreto": "INCORRECT_REQUIREMENT",
        "Inscrições encerradas": "REGISTRATION_CLOSED",
        "Curso duplicado": "DUPLICATE",
        Outro: "OTHER",
      };
      const payload =
        f.dataset.form === "relato"
          ? {
              courseId: v("courseId"),
              category: categories[v("category")],
              message: v("mensagem"),
              website: v("website"),
            }
          : {
              email: v("email"),
              consent: d.has("consent"),
              consentVersion: demoConsentVersion,
              frequency:
                v("freq") === "Assim que surgir"
                  ? "IMMEDIATE"
                  : v("freq") === "Resumo quinzenal"
                    ? "BIWEEKLY"
                    : "WEEKLY",
              website: v("website"),
              filters: {
                theme: v("tema"),
                mode: v("mode"),
                state: v("uf"),
                institution: v("inst") || "Todas",
                entry: v("entry") || "Todas",
                maxHours: v("max") || "Qualquer duração",
                certificate: d.has("cert"),
              },
            };
      submit.disabled = true;
      msg.textContent = "Enviando…";
      try {
        const response = await fetch(
          f.dataset.form === "relato" ? "/api/reports/" : "/api/alerts/",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            result.message ||
              result.error ||
              "Não foi possível enviar. Tente novamente.",
          );
        msg.className = "formmsg full success";
        msg.textContent = result.message;
      } catch (error) {
        msg.className = "formmsg full error";
        msg.textContent =
          error.message || "Confira a conexão e tente novamente.";
      } finally {
        submit.disabled = false;
      }
    };
  }
}
