import { NextResponse } from "next/server";
import { database } from "../../../src/lib/database";
export async function GET() {
  try {
    await database().$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      version: process.env.APP_VERSION || "development",
    });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503 });
  }
}
