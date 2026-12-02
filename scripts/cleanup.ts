import { database } from "../src/lib/database";
const db = database();
try {
  const now = new Date();
  const [sessions, limits, adminResets, publicSessions, publicTokens, grants, contactChanges] = await db.$transaction([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.administrativePasswordReset.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.publicAccountSession.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.publicAccountToken.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.publicAccountProviderGrant.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.publicAccountContactChange.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  console.log(
    JSON.stringify({
      expiredSessionsRemoved: sessions.count,
      expiredRateLimitsRemoved: limits.count,
      expiredAdminResetsRemoved: adminResets.count,
      expiredPublicSessionsRemoved: publicSessions.count,
      expiredPublicTokensRemoved: publicTokens.count,
      expiredProviderGrantsRemoved: grants.count,
      expiredContactChangesRemoved: contactChanges.count,
    }),
  );
} finally {
  await db.$disconnect();
}
