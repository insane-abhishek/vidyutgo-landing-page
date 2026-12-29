export type Profile = { id: string; name: string; can_host: boolean; can_drive: boolean; can_review: boolean };

export async function request<T>(path: string, method = "GET", data?: object): Promise<T> {
  const endpoint = import.meta.env.PROD ? `/api/gateway?endpoint=${encodeURIComponent(path)}` : `/api/market/${path}`;
  const res = await fetch(endpoint, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(import.meta.env.PROD ? 90000 : 15000),
  });
  if (res.status === 401 && path !== "login") {
    if (path === "me") return null;
    window.location.reload();
    throw new Error("Session expired.");
  }
  if (res.status >= 500) throw new Error("Service unavailable. Please try again shortly.");
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Please try again.");
  return body;
}
