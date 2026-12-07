import { select, esc, icon } from "./ui.js";
import { demoConsentText, demoConsentVersion } from "./privacy.js";
import { reportCategories } from "./report-categories.js";
export function alerts(data, full = false) {
  const interest =
    new URLSearchParams(globalThis.location?.search || "").get("tema") || "";
  return `<form method="dialog" data-form="alerta" class="formgrid" novalidate><label>Assunto de interesse<input name="tema" value="${esc(interest)}" placeholder="Ex.: tecnologia" required></label>${select("mode", "Modalidade", ["Todas", "On-line", "Presencial", "Híbrido"])}${select("uf", "Estado", ["Todos", "Nacional", ..."AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ")])}${full ? select("inst", "Instituição", ["Todas", ...new Set(data.map((c) => c.institution))]) + select("entry", "Forma de ingresso", ["Todas", "Sem seleção", "Ordem de inscrição", "Seleção por sorteio"]) + select("max", "Carga horária máxima", ["Qualquer duração", "20 horas", "40 horas", "60 horas"]) + select("freq", "Frequência", ["Resumo semanal", "Assim que surgir", "Resumo quinzenal"]) + '<label class="check"><input type="checkbox" name="cert">Somente com certificado</label>' : ""}<label>E-mail<input name="email" type="email" required placeholder="nome@example.test"></label><p class="full">Use apenas dados fictícios e um endereço terminado em @example.test. O teste registra o aceite e as preferências. <a href="/privacidade/">Consulte o aviso de privacidade</a>.</p>${full ? '<p class="preview full" data-preview aria-live="polite"></p>' : ""}<label class="check full"><input type="checkbox" name="consent" required>${demoConsentText}</label><p class="formmsg full" aria-live="polite"></p><button class="btn">${icon("bell")} Criar alerta</button></form>`;
}
export function contact() {
  return `<form method="dialog" data-form="contato" class="formgrid" novalidate>
    <label>Nome da instituição<input name="instituicao" required></label>
    <label>E-mail institucional<input type="email" name="email" required></label>
    <label class="full">Mensagem<textarea name="mensagem" required rows="4"></textarea></label>
    <p class="formmsg full" aria-live="polite"></p>
    <button type="submit" class="btn">Enviar mensagem</button>
  </form>`;
}
export function reportForm(courseId) {
  const options = Object.entries(reportCategories)
    .map(([code, label]) => `<option value="${code}">${esc(label)}</option>`)
    .join("");
  return `<form method="dialog" data-form="relato" class="formgrid" novalidate>
    <input type="hidden" name="courseId" value="${esc(courseId)}">
    <label class="full" data-report-input>Motivo do relato
      <select name="category" required><option value="">Selecione um motivo</option>${options}</select>
    </label>
    <label class="honeypot" aria-hidden="true">Não preencha<input name="website" tabindex="-1" autocomplete="off"></label>
    <label class="full" data-report-input>Qual informação precisa de correção? (opcional)
      <textarea name="mensagem" maxlength="500" rows="4" aria-describedby="reportHelp"></textarea>
    </label>
    <p class="full" id="reportHelp" data-report-input>Escreva até 500 caracteres sobre o curso. Evite dados pessoais. <a href="/privacidade/">Privacidade e direitos</a>.</p>
    <p class="formmsg full" aria-live="polite"></p>
    <label class="full" data-report-receipt hidden>Referência do relato
      <input type="text" readonly>
    </label>
    <button type="submit" class="btn" data-report-input>Enviar relato</button>
  </form>`;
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
      const submit = f.querySelector("button[type=submit],button.btn");
      if (submit.disabled) return;
      const report = f.dataset.form === "relato";
      f.querySelectorAll("[aria-invalid]").forEach((el) => {
        el.removeAttribute("aria-invalid");
        const ids = (el.getAttribute("aria-describedby") || "").split(" ")
          .filter((id) => id && id !== msg.id);
        if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
        else el.removeAttribute("aria-describedby");
      });
      const invalid = f.querySelector(":invalid");
      if (invalid) {
        msg.textContent =
          report && invalid.name === "category"
            ? "Selecione o motivo do relato."
            : invalid.type === "email"
            ? "Digite um endereço de teste no formato nome@example.test."
            : invalid.type === "checkbox"
              ? "Marque a opção de consentimento para criar o alerta."
              : "Preencha o campo " +
                invalid.closest("label").textContent.trim() +
                ".";
        msg.className = "formmsg full error";
        invalid.setAttribute("aria-invalid", "true");
        msg.id = "erro-" + f.dataset.form;
        invalid.setAttribute("aria-describedby", [invalid.getAttribute("aria-describedby"), msg.id].filter(Boolean).join(" "));
        invalid.focus();
        return;
      }
      if (f.dataset.form === "contato") {
        msg.textContent =
          "Demonstração: nenhuma mensagem foi enviada ou armazenada.";
        return;
      }
      const d = new FormData(f),
        v = (k) => String(d.get(k) || "");
      const payload = report
          ? {
              courseId: v("courseId"),
              category: v("category"),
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
      msg.className = "formmsg full";
      msg.textContent = "Enviando…";
      let reportSent = false;
      try {
        const response = await fetch(
          report ? "/api/reports/" : "/api/alerts/",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
        const result = await response.json().catch(() => null);
        if (!response.ok || !result)
          throw new Error(
            result?.message ||
              result?.error ||
              "Não foi possível enviar. Tente novamente.",
          );
        msg.className = "formmsg full success";
        msg.textContent = result.message;
        if (report) {
          reportSent = true;
          f.querySelectorAll("[data-report-input]").forEach((el) => { el.hidden = true; });
          if (result.reference) {
            msg.textContent = "Relato enviado. Guarde a referência.";
            const receipt = f.querySelector("[data-report-receipt]");
            const input = receipt.querySelector("input");
            input.value = result.reference;
            receipt.hidden = false;
            if (f.closest("dialog")?.open) {
              input.focus();
              input.select();
            }
          }
        }
      } catch (error) {
        msg.className = "formmsg full error";
        msg.textContent =
          error instanceof TypeError
            ? "Confira a conexão e tente novamente."
            : error.message || "Não foi possível enviar. Tente novamente.";
      } finally {
        submit.disabled = reportSent;
      }
    };
  }
}
