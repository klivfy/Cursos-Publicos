import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import {
  transition,
  editable,
} from "../../../../src/modules/editorial/service";
import {
  requireOrigin,
  requireCsrf,
  jsonBody,
  AppError,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
import { fromBrasiliaInput } from "../../../../src/modules/editorial/labels";
const inputSchema = z
  .object({
    csrf: z.string(),
    courseId: z.string(),
    version: z.coerce.number().int().min(1),
    action: z.enum([
      "edit",
      "review",
      "approve",
      "publish",
      "archive",
      "reject",
      "outdated",
      "discard",
      "resume-automatic",
      "revert-automatic",
    ]),
    reason: z.string().trim().min(1).max(500),
    confirmed: z.literal("true").optional(),
  })
  .passthrough();
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const input = inputSchema.parse(await jsonBody(request));
    requireCsrf(context.token, input.csrf);
    if (input.action !== "edit" && input.confirmed !== "true")
      throw new AppError(400, "Confirme a decisão editorial.");
    const patch: Record<string, unknown> = {};
    for (const key of Object.keys(editable.shape)) {
      if (!(key in input)) continue;
      const value = input[key];
      if (
        ["officialUrl", "modality", "evidenceExcerpt", "offeringInstitutionId", "certifyingInstitutionId", "languageCode"].includes(key) &&
        typeof value === "string" &&
        !value.trim()
      ) {
        patch[key] = null;
        continue;
      }
      patch[key] =
        key === "workloadHours"
          ? value === ""
            ? null
            : Number(value)
          : [
                "free",
                "admissionAssessment",
                "lottery",
                "continuousEnrollment",
                "certificate",
                "certificateFree",
              ].includes(key)
            ? z.enum(["true", "false", "null"]).parse(value) === "null"
              ? null
              : value === "true"
            : [
                  "registrationStart",
                  "registrationEnd",
                  "verifiedAt",
                  "courseStart",
                  "courseEnd",
                ].includes(key)
              ? value
                ? fromBrasiliaInput(
                    z.iso.datetime({ precision: -1 }).parse(String(value) + "Z").slice(0, -1),
                  ).toISOString()
                : null
              : value;
    }
    return NextResponse.json(
      await transition(
        context.user.id,
        input.courseId,
        input.version,
        input.action,
        patch,
        input.reason,
      ),
    );
  } catch (error) {
    return failure(error);
  }
}
