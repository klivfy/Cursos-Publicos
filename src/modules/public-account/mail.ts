import { createTransport } from "nodemailer";
import { z } from "zod";
import { AppError } from "../../lib/security";
import { LocalMailbox, type EmailMessage } from "../alerts/transport";

const smtpSettings = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z.enum(["465", "587"]),
  SMTP_USER: z.string().min(1),
  SMTP_PASSWORD: z.string().min(1),
  EMAIL_FROM: z.email(),
  APP_BASE_URL: z.url({ protocol: /^https$/ }),
});

export function accountMailMode(scope: "public" | "admin" = "public"): "local" | "smtp" | null {
  if (["development", "test"].includes(process.env.APP_ENV || ""))
    return "local";
  if (
    ["staging", "production"].includes(process.env.APP_ENV || "") &&
    (scope === "admin" ? process.env.ADMIN_EMAIL_PROVIDER : process.env.ACCOUNT_EMAIL_PROVIDER) === "smtp" &&
    smtpSettings.safeParse(process.env).success
  )
    return "smtp";
  return null;
}

export async function sendAccountMail(message: EmailMessage, scope: "public" | "admin" = "public") {
  const mode = accountMailMode(scope);
  if (mode === "local") return new LocalMailbox().send(message);
  if (mode !== "smtp") throw new AppError(503, "Envio de e-mail indisponível.");
  const settings = smtpSettings.parse(process.env);
  const transport = createTransport({
    host: settings.SMTP_HOST,
    port: Number(settings.SMTP_PORT),
    secure: settings.SMTP_PORT === "465",
    requireTLS: true,
    tls: { minVersion: "TLSv1.2" },
    auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transport.sendMail({ ...message, from: settings.EMAIL_FROM });
}
