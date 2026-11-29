import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { session, sessionCookie } from "./service";
import { csrf, AppError } from "../../lib/security";
export async function currentAdmin() {
  const value = (await cookies()).get(sessionCookie)?.value;
  const user = await session(value);
  return user && value ? { user, csrf: csrf(value), token: value } : null;
}
export async function requireAdmin() {
  const context = await currentAdmin();
  if (!context) redirect("/admin/login/");
  return context;
}
export async function requireApiAdmin() {
  const context = await currentAdmin();
  if (!context) throw new AppError(401, "Entre novamente para continuar.");
  return context;
}
