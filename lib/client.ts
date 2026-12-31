export class ApiError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("You seem to be offline. Check your connection and try again.", "offline");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null)
    throw new ApiError(data?.error ?? "Something went wrong. Please try again.", data?.code ?? "server");
  return data as T;
}

export const errorText = (e: unknown) =>
  e instanceof ApiError ? e.message : "Something went wrong. Please try again.";
