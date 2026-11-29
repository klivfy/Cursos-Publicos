import { database } from "../src/lib/database";
const db = database();
try {
  const now = new Date();
  const [sessions, limits] = await db.$transaction([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  console.log(
    JSON.stringify({
      expiredSessionsRemoved: sessions.count,
      expiredRateLimitsRemoved: limits.count,
    }),
  );
} finally {
  await db.$disconnect();
}
