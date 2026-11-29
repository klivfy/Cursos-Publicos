import { NextResponse } from "next/server";
import { publishedDetail } from "../../../../src/modules/courses/service";
import { failure } from "../../../../src/lib/http";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const item = await publishedDetail((await params).slug);
    return NextResponse.json(
      { items: item ? [item] : [] },
      { status: item ? 200 : 404, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
