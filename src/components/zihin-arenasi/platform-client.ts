export class ArenaRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function platformApi<T>(url: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin", cache: "no-store", signal,
    ...(body === undefined ? {} : {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new ArenaRequestError(response.status, data?.message ?? "Arena isteği tamamlanamadı.");
  return data as T;
}

export function arenaError(error: unknown) {
  return error instanceof Error ? error.message : "Arena isteği tamamlanamadı.";
}
