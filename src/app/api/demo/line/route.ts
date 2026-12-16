import { acceptsDemo } from "@/lib/demo-request";
import { NextRequest, NextResponse } from "next/server";
import { applyEvent, newMember, type Member } from "@/lib/demo-line";

const sessions = new Map<string, { member: Member; expires: number }>();
const cookie = "hfd-demo";
const headers = { "Cache-Control": "private, no-store" };

// Only synthetic accounts exist here. No real LINE token, user ID or push endpoint.
export async function POST(req: NextRequest) {
  if (!acceptsDemo(req)) return new Response(null, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.action !== "string")
    return new Response(null, { status: 400 });
  const now = Date.now();
  for (const [key, session] of sessions)
    if (session.expires <= now) sessions.delete(key);
  let key = req.cookies.get(cookie)?.value ?? "";
  if (body.action === "logout") {
    sessions.delete(key);
    const response = NextResponse.json({ member: null }, { headers });
    response.cookies.delete(cookie);
    return response;
  }
  if (body.action === "login" && !sessions.has(key)) {
    if (sessions.size >= 500) sessions.delete(sessions.keys().next().value!);
    key = crypto.randomUUID();
    sessions.set(key, { member: newMember(), expires: now + 3600000 });
  }
  const session = sessions.get(key);
  if (!session) return NextResponse.json({ member: null }, { headers });
  const message = ["login", "read"].includes(body.action)
    ? ""
    : applyEvent(session.member, body.action, body.index, body.km);
  const response = NextResponse.json(
    { member: session.member, message },
    { headers },
  );
  if (body.action === "login")
    response.cookies.set(cookie, key, {
      httpOnly: true,
      sameSite: "strict",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 3600,
    });
  return response;
}
