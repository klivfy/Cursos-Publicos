import { LocalMailbox, confirmationEmail } from "./transport";
import { z } from "zod";
import { database } from "../../lib/database";
import { digest, token, AppError } from "../../lib/security";
import { demoAlertsAvailable } from "../privacy/config";
import { demoConsentVersion } from "../../../public/js/privacy.js";
export const alertInput = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((v) => v.trim().toLowerCase()),
    consent: z.literal(true),
    consentVersion: z.literal(demoConsentVersion),
    frequency: z.enum(["IMMEDIATE", "WEEKLY", "BIWEEKLY"]),
    filters: z
      .object({
        theme: z.string().trim().min(1).max(150),
        mode: z.enum(["Todas", "On-line", "Presencial", "Híbrido"]),
        state: z.string().max(30),
        institution: z.string().max(150).default("Todas"),
        entry: z
          .enum([
            "Todas",
            "Sem seleção",
            "Ordem de inscrição",
            "Seleção por sorteio",
          ])
          .default("Todas"),
        maxHours: z
          .enum(["Qualquer duração", "20 horas", "40 horas", "60 horas"])
          .default("Qualquer duração"),
        certificate: z.boolean().default(false),
      })
      .strict(),
    website: z.string().max(200).default(""),
  })
  .strict();
export async function createAlert(input: unknown) {
  if (!demoAlertsAvailable())
    throw new AppError(503, "Alertas de teste indisponíveis neste ambiente.");
  const data = alertInput.parse(input);
  const message =
    "Alerta criado para teste. Nenhum e-mail será enviado. Se o endereço já estiver cadastrado, suas preferências serão preservadas.";
  if (data.website) return { message };
  if (!data.email.endsWith("@example.test"))
    throw new AppError(
      422,
      "Use um endereço fictício terminado em @example.test.",
    );
  const db = database();
  const verification = token(),
    unsubscribe = token();
  const record = await db.alert.upsert({
    where: { normalizedEmail: data.email },
    update: {},
    create: {
      email: data.email,
      normalizedEmail: data.email,
      filters: data.filters,
      frequency: data.frequency,
      consent: true,
      consentAt: new Date(),
      consentSource: "public-alert-form",
      consentVersion: data.consentVersion,
      verificationTokenHash: digest(verification),
      unsubscribeTokenHash: digest(unsubscribe),
    },
  });
  if (record.verificationTokenHash === digest(verification)) {
    try {
      await new LocalMailbox().send(
        confirmationEmail(data.email, verification, unsubscribe),
      );
    } catch {
      await db.alert.deleteMany({
        where: {
          id: record.id,
          verifiedAt: null,
          verificationTokenHash: digest(verification),
        },
      });
      throw new AppError(
        503,
        "Não foi possível registrar o alerta de teste. Tente novamente.",
      );
    }
  }
  // Tokens are confined to a local private mailbox; never returned by the public API.
  return { message };
}
export async function alertToken(
  action: "verify" | "unsubscribe",
  value: string,
) {
  z.string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(value);
  const db = database();
  if (action === "verify") {
    if (!demoAlertsAvailable())
      throw new AppError(503, "Alertas de teste indisponíveis neste ambiente.");
    const result = await db.alert.updateMany({
      where: {
        verificationTokenHash: digest(value),
        verifiedAt: null,
        consentVersion: demoConsentVersion,
        normalizedEmail: { endsWith: "@example.test" },
        createdAt: { gte: new Date(Date.now() - 24 * 3600000) },
      },
      data: {
        active: true,
        verifiedAt: new Date(),
        verificationTokenHash: null,
      },
    });
    if (!result.count)
      throw new AppError(400, "Este link expirou ou já foi utilizado.");
    return {
      message:
        "E-mail confirmado. O envio de alertas continua em modo de teste.",
    };
  }
  await db.alert.updateMany({
    where: { unsubscribeTokenHash: digest(value) },
    data: {
      active: false,
      unsubscribedAt: new Date(),
      unsubscribeTokenHash: null,
      verificationTokenHash: null,
    },
  });
  return { message: "Cancelamento registrado, se o link era válido." };
}
