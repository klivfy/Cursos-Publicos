import { NextResponse } from "next/server";
import { listInstitutions } from "../../../src/modules/institutions/service";
import { failure } from "../../../src/lib/http";
export async function GET() {
  try {
    return NextResponse.json({ items: await listInstitutions() });
  } catch (error) {
    return failure(error);
  }
}
