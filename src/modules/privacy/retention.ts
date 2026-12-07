import type { Prisma } from "@prisma/client";
import { database } from "../../lib/database";
import { privacyReportNotice, proposedReportRetentionDays } from "./config";

function reportRetentionDays() {
  return privacyReportNotice()?.days ?? proposedReportRetentionDays;
}

export function reportTextDue(now = new Date(), days = reportRetentionDays()): Prisma.UserReportWhereInput {
  return {
    status: { in: ["RESOLVED", "DISMISSED"] },
    reviewedAt: { lte: new Date(now.getTime() - days * 86_400_000) },
    redactedAt: null,
    OR: [{ message: { not: null } }, { resolutionNote: { not: null } }],
  };
}

export async function retentionPreview(now = new Date()) {
  const db = database();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
  const reportTextDays = reportRetentionDays();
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
        db.userReport.count({ where: reportTextDue(now, reportTextDays) }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
  return {
    mode: "read-only",
    calculatedAt: now.toISOString(),
    reportTextDays,
    expiredTechnicalRecords: { sessions, limits },
    candidatesUnderProposedPolicy: {
      unverifiedAlerts,
      canceledAlerts,
      resolvedReports,
    },
  };
}
