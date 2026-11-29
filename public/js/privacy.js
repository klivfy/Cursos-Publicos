import { crumb, esc } from "./ui.js";
import { klivfy } from "./klivfy.js";

export const demoConsentVersion = "alerta-demonstrativo-2026-11-27";
export const demoConsentText =
  "Concordo com o registro do endereço fictício e das preferências para testar o alerta.";

export function privacyNotice(
  controller,
  reportsEnabled,
  reportNotice,
  {
    alertsEnabled = true,
    showDemoContact = true,
    institutionalContactEnabled = false,
    supportEnabled = false,
  } = {},
) {
  const contact = controller
    ? `<p>Controlador: <strong>${esc(controller.name)}</strong>. Para questões de privacidade e solicitações sobre seus dados, escreva para <a href="mailto:${encodeURIComponent(controller.email)}">${esc(controller.email)}</a>.</p>`
    : "<p>O canal do responsável pelo tratamento será informado quando a implantação estiver configurada.</p>";
  return `<div class="wrap page">${crumb("Privacidade")}<div class="editorial">
    <h1>Privacidade</h1>
    <p>Este aviso descreve o tratamento de dados no Curso Público, um projeto da ${klivfy.name}.</p>
    ${contact}
    <h2>Catálogo e favoritos</h2>
    <p>Você pode consultar o catálogo sem criar conta. Ao navegar sem entrar, os favoritos ficam neste navegador. Quando você entra na sua conta, salvamos os cursos escolhidos para que possa consultá-los em outros dispositivos. Você pode copiar os favoritos do navegador para a conta e apagar a lista em Favoritos.</p>
    <p>A inscrição acontece no portal da instituição. Consulte o aviso de privacidade daquele portal antes de enviar seus dados.</p>
    <h2>Relatos sobre cursos</h2>
    ${
      reportsEnabled
        ? "<p>Usamos o identificador do curso, a categoria e a observação opcional para investigar e corrigir informações. A equipe editorial acessa o registro e a resolução. Envie apenas fatos sobre o curso. Evite nome, documentos, e-mail, telefone e informações sensíveis.</p><p>Guarde a referência exibida no envio se quiser mencionar o relato em um pedido de privacidade.</p>"
        : "<p>O recebimento de relatos está indisponível nesta implantação.</p>"
    }
    ${
      reportsEnabled && reportNotice
        ? `<p><strong>Conservação dos relatos.</strong> ${esc(reportNotice.retention)}</p><p><strong>Compartilhamento dos relatos.</strong> ${esc(reportNotice.sharing)}</p>`
        : ""
    }
    ${alertsEnabled ? "<h2>Alertas de demonstração</h2><p>O teste aceita endereços fictícios. O endereço, as preferências, o aceite e o resultado da confirmação ou cancelamento ficam no banco. Os links de teste são gravados em uma caixa local de acesso restrito. O teste funciona sem entrega externa.</p>" : ""}
    ${showDemoContact && !institutionalContactEnabled ? "<p>O formulário institucional de demonstração funciona no navegador. Use dados fictícios.</p>" : ""}
    ${supportEnabled || institutionalContactEnabled ? "<h2>Atendimento da Klivfy</h2><p>Ao acessar um canal da Klivfy, consulte o aviso de privacidade correspondente. Envie somente os dados necessários ao atendimento. Para exercer direitos sobre os dados do Curso Público, use o canal informado neste aviso.</p>" : ""}
    <h2>Conta pública</h2>
    <p>Usamos seu e-mail para confirmar o cadastro e recuperar o acesso. O nome de exibição é opcional. A senha é protegida por hash. O cookie da conta mantém sua sessão por até oito horas. Sair encerra a sessão neste dispositivo e redefinir a senha encerra todas as sessões da conta.</p>
    <h2>Segurança e conservação</h2>
    <p>Usamos uma chave protegida e de curta duração para limitar abuso. A administração usa cookie de sessão e registra ações necessárias ao controle editorial. Cabe ao controlador atender às solicitações sobre dados pessoais. A equipe pode remover texto pessoal de um relato mantendo o registro técnico da correção.</p>
    <h2>Seus direitos</h2>
    <p>Você pode solicitar confirmação e acesso, correção, informação sobre compartilhamento, bloqueio, anonimização ou eliminação nos casos aplicáveis. Também pode revogar um consentimento e apresentar petição à ANPD. Para solicitar atendimento, informe somente a operação e a referência necessária. O responsável poderá confirmar sua titularidade por um canal seguro.</p>
  </div></div>`;
}
