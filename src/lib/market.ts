export type Profile = { id: string; name: string; can_host: boolean; can_drive: boolean; can_review: boolean };

export async function request<T>(path: string, method = "GET", data?: object): Promise<T> {
  const res = await fetch(`/api/market/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 401 && path !== "login") {
    if (path === "me") return null;
    window.location.reload();
    throw new Error("Session expired.");
  }
  if (res.status >= 500) throw new Error("Service unavailable. Check the local API and try again.");
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Please try again.");
  return body;
}
