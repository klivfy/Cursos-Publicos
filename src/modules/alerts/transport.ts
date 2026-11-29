import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
export type EmailMessage = { to: string; subject: string; text: string };
export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}
export class LocalMailbox implements EmailTransport {
  async send(message: EmailMessage) {
    if (process.env.APP_ENV === "production")
      throw Error("Transporte demonstrativo não permitido em produção.");
    const directory = resolve(process.env.LOCAL_MAIL_DIR || ".local-mail");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(
      resolve(directory, randomUUID() + ".json"),
      JSON.stringify(message, null, 2),
      { mode: 0o600, flag: "wx" },
    );
  }
}
export function confirmationEmail(
  email: string,
  verification: string,
  unsubscribe: string,
): EmailMessage {
  const base = new URL(process.env.APP_BASE_URL || "http://localhost:3000");
  return {
    to: email,
    subject: "Curso Público — confirme seu alerta de teste",
    text:
      "Mensagem demonstrativa, sem entrega externa. Confirme em até 24 horas: " +
      new URL("/alertas/confirmar/#token=" + verification, base).href +
      "\nPara cancelar: " +
      new URL("/alertas/cancelar/#token=" + unsubscribe, base).href +
      "\nConfirmar este exemplo não habilita campanhas reais.",
  };
}
export function weeklyEmail(
  email: string,
  titles: string[],
  cancelUrl: string,
): EmailMessage {
  return {
    to: email,
    subject: "Curso Público — resumo semanal de teste",
    text:
      "Confira os requisitos no portal oficial.\n" +
      titles.map((t) => "- " + t).join("\n") +
      "\nCancelar alerta: " +
      cancelUrl,
  };
}
