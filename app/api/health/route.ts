import { NextResponse } from "next/server";
import { database } from "../../../src/lib/database";
export async function GET() {
  const environment = process.env.APP_ENV || "development";
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || process.env.APP_VERSION || "development";
  try {
    await database().$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      version,
      environment,
      database: "ok",
    });
  } catch {
    return NextResponse.json(
      { status: "unavailable", version, environment, database: "unavailable" },
      { status: 503 },
    );
  }
}
