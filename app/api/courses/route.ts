import { NextResponse } from "next/server";
import {
  catalogQuery,
  publishedBySlugs,
} from "../../../src/modules/courses/service";
import { failure } from "../../../src/lib/http";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if (params.has("saved")) {
      const items = await publishedBySlugs(params.getAll("saved"));
      return NextResponse.json(
        { items },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(await catalogQuery(params), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
