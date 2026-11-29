import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, logEvent } from "./security";
export function failure(error: unknown) {
  if (error instanceof AppError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      { error: "Confira os campos informados." },
      { status: 400 },
    );
  logEvent("request_failed", {
    kind: error instanceof Error ? error.name : "unknown",
  });
  return NextResponse.json(
    { error: "Não foi possível concluir. Tente novamente." },
    { status: 500 },
  );
}
