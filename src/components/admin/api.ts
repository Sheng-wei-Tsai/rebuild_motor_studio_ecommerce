"use client";

import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";

// Requests to the owner APIs. When one needs a check of who is holding the phone, the
// dialog in admin/layout.tsx asks, and the request is sent again.

export type Answer = { ok: boolean; status: number; data: Record<string, unknown> };

export async function post(path: string, body: Record<string, unknown>): Promise<Answer> {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
  return { ok: res?.ok ?? false, status: res?.status ?? 0, data: (await res?.json().catch(() => null)) ?? {} };
}
export const demoSignIn = async () => (await post("/api/admin/session", { action: "demo" })).ok;
export const signOut = async () => (await post("/api/admin/session", { action: "logout" })).ok;

/** `options`: what the phone must sign for this one request. Without them, a check that covers five minutes. */
export type Asked = { code?: string; mode?: string; options?: PublicKeyCredentialRequestOptionsJSON };
/** The phone's answer, `true` when there is nothing to pass on, or null when the person stopped. */
type Ask = (asked: Asked) => Promise<unknown>;
let ask: Ask | null = null;
/** Set by the one dialog on the page. */
export const setFreshAsk = (next: Ask | null) => void (ask = next);

/** fetch(), plus the passkey check when the server wants one. */
export async function adminFetch(input: string, init?: RequestInit): Promise<Response> {
  const send = (more?: object) => fetch(input, { cache: "no-store", ...init, ...(more ? { body: JSON.stringify({ ...JSON.parse(String(init?.body)), ...more }) } : {}) });
  const res = await send();
  if (res.status !== 403 || !ask) return res;
  const data = (await res.clone().json().catch(() => null)) as Asked | null;
  if (data?.code !== "fresh_passkey" && data?.code !== "confirm_passkey") return res;
  const answer = await ask(data);
  return !answer ? res : data.options ? send({ answer }) : send();
}
