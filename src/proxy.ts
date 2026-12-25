import { NextResponse, type NextRequest } from "next/server";
import { ownerPolicy, photoOrigin } from "@/lib/csp.mjs";

/**
 * A strict content policy for the owner's pages and the posting page: a script
 * someone managed to inject has no nonce and does not run. Next reads the nonce
 * from the request header and puts it on its own scripts. This only sets headers;
 * who may do what is decided by forAdmin in each API route.
 */
export function proxy(request: NextRequest) {
  // Sends its own, tighter policy.
  if (request.nextUrl.pathname === "/admin/launch") return NextResponse.next();
  const csp = ownerPolicy(Buffer.from(crypto.randomUUID()).toString("base64"), photoOrigin(process.env));
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = { matcher: ["/admin/:path*", "/post/:path*"] };
