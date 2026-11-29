import { database } from "../../lib/database";

export async function retentionPreview(now = new Date()) {
  const db = database();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
  const days365Ago = new Date(now.getTime() - 365 * 86_400_000);
  const [sessions, limits, unverifiedAlerts, canceledAlerts, resolvedReports] =
    await db.$transaction(
      [
        db.session.count({ where: { expiresAt: { lt: now } } }),
        db.rateLimit.count({ where: { expiresAt: { lt: now } } }),
        db.alert.count({
          where: {
            active: false,
            verifiedAt: null,
            unsubscribedAt: null,
            createdAt: { lt: thirtyDaysAgo },
          },
        }),
        db.alert.count({
          where: { active: false, unsubscribedAt: { lt: thirtyDaysAgo } },
        }),
        db.userReport.count({
          where: {
            status: { in: ["RESOLVED", "DISMISSED"] },
            reviewedAt: { lt: days365Ago },
          },
        }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
  return {
    mode: "read-only",
    calculatedAt: now.toISOString(),
    expiredTechnicalRecords: { sessions, limits },
    candidatesUnderProposedPolicy: {
      unverifiedAlerts,
      canceledAlerts,
      resolvedReports,
    },
  };
}
