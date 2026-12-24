import { floor } from "@/lib/demo-floor";
import { demoEnabled } from "@/lib/demo-gate";
import { clearBays } from "@/lib/demo-operations";
import { acceptsDemo } from "@/lib/demo-request";
import { act, isRole, newSession, view, type Role, type Session } from "@/lib/desk";
import { NextRequest, NextResponse } from "next/server";

const sessions = new Map<string, Session>();
function expire(key: string, now: number) {
  const session = sessions.get(key);
  if (session) clearBays(floor, session.demoId, now);
  sessions.delete(key);
}
const cookie = "hfd-demo";
const headers = { "Cache-Control": "private, no-store" };

// Only synthetic accounts exist here. No real LINE token, user ID, database or
// push endpoint. The requested role must have been granted by an explicit login.
export async function POST(req: NextRequest) {
  if (!demoEnabled()) return new Response(null, { status: 404 });
  if (!acceptsDemo(req)) return new Response(null, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.action !== "string")
    return new Response(null, { status: 400 });
  const role: Role = body.as === undefined ? "rider" : body.as;
  if (!isRole(role)) return new Response(null, { status: 400 });
  const now = Date.now();
  for (const [key, session] of sessions)
    if (session.expires <= now) expire(key, now);
  let key = req.cookies.get(cookie)?.value ?? "";
  if (body.action === "logout") {
    expire(key, now);
    const response = NextResponse.json({ member: null }, { headers });
    response.cookies.delete(cookie);
    return response;
  }
  let session = sessions.get(key);
  if (body.action === "login") {
    if (!session) {
      if (sessions.size >= 500) expire(sessions.keys().next().value!, now);
      key = crypto.randomUUID();
      session = newSession(now, role);
      sessions.set(key, session);
    } else if (!session.roles.includes(role)) session.roles.push(role);
  }
  if (!session) return NextResponse.json({ member: null }, { headers });
  if (!session.roles.includes(role))
    return NextResponse.json(
      { member: null, role, roles: session.roles, needRole: true },
      { headers, status: body.action === "read" ? 200 : 403 },
    );
  const result = act(session, role, body, floor, now);
  const payload = {
    ...view(session, role, now, {
      stockView: body.stockView === true,
      insightDays: body.insightDays,
    }),
    message: result.message,
    problem: result.problem,
  };
  const response = NextResponse.json(payload, {
    headers,
    status: result.denied ? 403 : result.problem ? 409 : 200,
  });
  if (body.action === "login")
    response.cookies.set(cookie, key, {
      httpOnly: true,
      sameSite: "strict",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: Math.ceil((session.expires - now) / 1000),
    });
  return response;
}
