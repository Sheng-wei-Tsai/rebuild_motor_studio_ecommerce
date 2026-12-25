// The doors that are open before anyone is signed in: signing in, and adding a
// phone with a code. Same address and same-origin JSON as everything else, a try
// counted for each, and one answer for every reason to say no.

import { adminMode, atRightAddress } from "./config";
import { allowed } from "./limits";
import { writeAllowed } from "@/lib/journal/admin-auth";
import { adminJson } from "@/lib/journal/admin-http";
import { StoreError } from "@/lib/store/table";

/** A passkey answer is about 2 KB, a new passkey up to 10 KB. */
const MAX_BODY = 32_768;
type Body = Record<string, unknown>;

export const withCookies = (res: Response, ...cookies: string[]) => {
  for (const c of cookies) res.headers.append("set-cookie", c);
  return res;
};
export const refused = () => adminJson({ error: "refused" }, 401);

export async function atTheDoor(request: Request, work: (body: Body, count: (kind: "ask" | "code") => Promise<Response | null>) => Promise<Response>): Promise<Response> {
  if (adminMode() === "unavailable" || !atRightAddress(request)) return adminJson({ error: "not_configured", mode: "unavailable" }, 503);
  if (!writeAllowed(request)) return adminJson({ error: "forbidden" }, 403);
  const text = await request.text().catch(() => "");
  let body: unknown = null;
  try {
    body = text.length > MAX_BODY ? null : JSON.parse(text);
  } catch {
    // Answered below.
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return adminJson({ error: "bad request" }, 400);
  try {
    return await work(body as Body, async (kind) => ((await allowed(kind, request)) ? null : adminJson({ error: "too_many" }, 429)));
  } catch (error) {
    if (error instanceof StoreError) return adminJson({ error: "storage" }, 503);
    throw error;
  }
}
