import { NextResponse, type NextRequest } from "next/server";
import { deskAddress } from "@/lib/admin/address.mjs";
import { ownerPolicy, photoOrigin } from "@/lib/csp.mjs";

/**
 * The owner's pages and the posting page: on the desk's own host only, and with a
 * strict content policy, so that a script someone managed to inject has no nonce and
 * does not run. Next reads the nonce from the request header and puts it on its own
 * scripts. Who may do what is decided in each API route (forAdmin, forPhone).
 * The other direction, public pages on the desk's host, is in next.config.mjs.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const desk = deskAddress(process.env);
  if (desk && request.headers.get("host") !== desk.host) {
    const there = new URL(desk.origin);
    there.pathname = pathname;
    there.search = search;
    return NextResponse.redirect(there);
  }
  // Sends its own, tighter policy.
  if (pathname === "/admin/launch") return NextResponse.next();
  const csp = ownerPolicy(Buffer.from(crypto.randomUUID()).toString("base64"), photoOrigin(process.env));
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", csp);
  return response;
}

// In capitals too: /Admin/none is no page, but its "not found" needs the same host and policy,
// and next.config.mjs, which does not look at capitals, leaves it to this file.
export const config = { matcher: ["/:desk([aA][dD][mM][iI][nN]|[pP][oO][sS][tT])/:path*"] };
