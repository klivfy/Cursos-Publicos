export async function batchRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...options });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null)
    throw new Error(typeof data?.error === "string" ? data.error : "Não foi possível concluir. Tente novamente.");
  return data as T;
}

export function batchPost<T>(path: string, data: unknown) {
  return batchRequest<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.";
}
