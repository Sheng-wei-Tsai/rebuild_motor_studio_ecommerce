"use client";

// Requests to the owner APIs. When one needs a fresh check of who is holding the
// phone, the dialog in admin/layout.tsx asks, and the request is sent again.

export type Answer = { ok: boolean; status: number; data: Record<string, unknown> };

export async function post(path: string, body: Record<string, unknown>): Promise<Answer> {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
  return { ok: res?.ok ?? false, status: res?.status ?? 0, data: (await res?.json().catch(() => null)) ?? {} };
}
export const demoSignIn = async () => (await post("/api/admin/session", { action: "demo" })).ok;
export const signOut = async () => (await post("/api/admin/session", { action: "logout" })).ok;

type Ask = (mode: string) => Promise<boolean>;
let ask: Ask | null = null;
/** Set by the one dialog on the page. */
export const setFreshAsk = (next: Ask | null) => void (ask = next);

/** fetch(), plus the fresh passkey check when the server wants one. */
export async function adminFetch(input: string, init?: RequestInit): Promise<Response> {
  const send = () => fetch(input, { cache: "no-store", ...init });
  const res = await send();
  if (res.status !== 403 || !ask) return res;
  const data = (await res.clone().json().catch(() => null)) as { code?: string; mode?: string } | null;
  return data?.code === "fresh_passkey" && (await ask(data.mode ?? "")) ? send() : res;
}
