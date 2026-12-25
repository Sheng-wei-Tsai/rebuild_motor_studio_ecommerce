"use client";

// The browser's half of the passkey. Every way it can go wrong becomes one short
// sentence that says what to do next. The server never says why it refused.

import { browserSupportsWebAuthn, startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { post } from "./api";

export type Outcome = { ok: true; person?: string } | { ok: false; problem: string; already?: boolean };
const no = (problem: string, already?: boolean): Outcome & { ok: false } => ({ ok: false, problem, already });

/**
 * A browser inside another app has no passkeys. "Line/" in the user agent is what
 * LINE sends today; LINE does not promise it, so this only chooses which help to show.
 */
export function insideApp(): "line" | "other" | null {
  const agent = navigator.userAgent;
  return /\bLine\//i.test(agent) ? "line" : /FBAN|FBAV|Instagram/.test(agent) ? "other" : browserSupportsWebAuthn() ? null : "other";
}
/** LINE opens a link with this parameter in Safari or Chrome. */
export function outsideLink(): string {
  const url = new URL(location.href);
  url.searchParams.set("openExternalBrowser", "1");
  return url.href;
}

function fromServer({ status, data }: { status: number; data: Record<string, unknown> }, refused: string): Outcome {
  if (status === 0) return no("連不上網路，請再試一次。");
  if (status === 429) return no("試太多次了，請等 15 分鐘再試。");
  if (data.error === "unauthorized") return no("登入已經過期，請重新整理後再登入。");
  if (status === 503) return no("現在連不上後台，請稍後再試。");
  return no(refused);
}
const errorName = (error: unknown) => (error instanceof Error ? `${(error as { code?: string }).code ?? ""} ${error.name}` : "");

/** Face, finger or the phone's own passcode, once. */
export async function signWithPasskey(optionsJSON: PublicKeyCredentialRequestOptionsJSON, stopped = "沒有完成，請再按一次。"): Promise<{ answer: unknown } | (Outcome & { ok: false })> {
  try {
    return { answer: await startAuthentication({ optionsJSON }) };
  } catch (error) {
    // The browser does not tell "cancelled" from "no passkey here", on purpose.
    if (/NotAllowed|Abort/.test(errorName(error))) return no(stopped);
    return no("這支手機現在不能用 Face ID 或指紋登入。請確認已設定螢幕鎖，再試一次。");
  }
}

/** Signs in, or with `fresh` proves again who is holding a phone that is signed in. */
export async function provePasskey(fresh = false): Promise<Outcome> {
  const begun = await post("/api/admin/session", { action: "begin", fresh });
  if (!begun.ok) return fromServer(begun, "登入失敗，請再試一次。");
  const signed = await signWithPasskey(begun.data.options as PublicKeyCredentialRequestOptionsJSON, fresh ? "沒有完成，請再按一次。" : "沒有完成。請再按一次；這支手機如果還沒加入，要先用代碼加入。");
  if (!("answer" in signed)) return signed;
  const done = await post("/api/admin/session", { action: "finish", fresh, answer: signed.answer });
  return done.ok ? { ok: true } : fromServer(done, "這支手機不能登入。它可能已被停用，或還沒有加入。");
}

/** Adds this phone with a one-time code. Does not sign in. */
export async function joinWith(code: string): Promise<Outcome> {
  const wrong = "代碼不對、已經用過，或過期了。請再拿一組新的。";
  const begun = await post("/api/admin/enrol", { action: "begin", code });
  if (!begun.ok) return fromServer(begun, wrong);
  let answer;
  try {
    answer = await startRegistration({ optionsJSON: begun.data.options as PublicKeyCredentialCreationOptionsJSON });
  } catch (error) {
    const name = errorName(error);
    if (/PREVIOUSLY_REGISTERED|InvalidState/.test(name)) return no("這支手機已經加入過了，直接登入就可以。", true);
    if (/NotAllowed|Abort/.test(name)) return no("沒有完成。代碼還可以用，請再按一次。");
    return no("這支手機不能加入。請先設定螢幕鎖（Face ID、指紋或密碼），再試一次。");
  }
  const done = await post("/api/admin/enrol", { action: "finish", answer });
  return done.ok ? { ok: true, person: String(done.data.person ?? "") } : fromServer(done, wrong);
}
