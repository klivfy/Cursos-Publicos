import { publishedDetail } from "../../../src/modules/courses/service";
import { previewImage } from "../card";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const course = await publishedDetail((await params).slug);
  if (!course) return new Response("Curso não encontrado.", { status: 404 });
  return previewImage(course.title, `Curso gratuito · ${course.institution}`);
}
