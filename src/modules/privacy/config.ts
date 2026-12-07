import { z } from "zod";

const identity = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.email().max(254),
});
const reportRetentionDays = z.string().trim().regex(/^[1-9][0-9]{0,3}$/).transform(Number);
export const proposedReportRetentionDays = 365;

const reportNotice = z.object({
  days: reportRetentionDays,
  retention: z.string().trim().min(10).max(600),
  sharing: z.string().trim().min(10).max(600),
});
type Environment = Readonly<Record<string, string | undefined>>;

function demoEnvironment(env: Environment) {
  return ["development", "test", "staging"].includes(
    env.APP_ENV ?? env.NODE_ENV ?? "",
  );
}

export function privacyController(env: Environment = process.env) {
  const parsed = identity.safeParse({
    name: env.PRIVACY_CONTROLLER_NAME,
    email: env.PRIVACY_CONTACT_EMAIL?.trim(),
  });
  return parsed.success ? parsed.data : null;
}

export function privacyReportNotice(env: Environment = process.env) {
  const parsed = reportNotice.safeParse({
    days: env.PRIVACY_REPORT_RETENTION_DAYS,
    retention: env.PRIVACY_REPORT_RETENTION_INFO,
    sharing: env.PRIVACY_REPORT_SHARING_INFO,
  });
  if (!parsed.success) return null;
  const { days, retention, sharing } = parsed.data;
  return {
    days,
    retention: `Revisamos a necessidade de conservar o texto do relato e da resolução após ${days} ${days === 1 ? "dia" : "dias"} da decisão final. ${retention}`,
    sharing,
  };
}

export function reportsAvailable(env: Environment = process.env) {
  return (
    demoEnvironment(env) ||
    (env.APP_ENV === "production" &&
      env.PRIVACY_REPORTS_ENABLED === "true" &&
      privacyController(env) !== null &&
      privacyReportNotice(env) !== null)
  );
}

export function demoAlertsAvailable(env: Environment = process.env) {
  return (
    demoEnvironment(env) &&
    (!env.EMAIL_PROVIDER || env.EMAIL_PROVIDER === "demo")
  );
}
