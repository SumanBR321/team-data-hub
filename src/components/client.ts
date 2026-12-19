"use client";

// Calls one of our API routes from the browser and turns any failure into a readable message (ui-spec §5).
export async function callApi<T = unknown>(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }> {
  try {
    const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const issues = Array.isArray(data.issues) ? ` (${data.issues.join("; ")})` : "";
      return { ok: false, status: res.status, error: (data.error ?? `Request failed (${res.status})`) + issues };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0, error: "Network error — is the app still running?" };
  }
}
