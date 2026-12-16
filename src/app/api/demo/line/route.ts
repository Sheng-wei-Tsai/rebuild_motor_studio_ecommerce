import { newBook, changeOrder, type OrderBook } from "@/lib/orders";
import { acceptsDemo } from "@/lib/demo-request";
import { NextRequest, NextResponse } from "next/server";
import { applyEvent, newMember, type Member } from "@/lib/demo-line";

const sessions = new Map<
  string,
  { member: Member; expires: number; book: OrderBook; demoId: string }
>();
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
    const member = newMember();
    sessions.set(key, {
      book: newBook(member.mileage),
      demoId: crypto.randomUUID(),
      member,
      expires: now + 3600000,
    });
  }
  const session = sessions.get(key);
  if (!session) return NextResponse.json({ member: null }, { headers });
  const { book, member, demoId } = session;
  let message = "";
  let problem = "";
  if (body.action === "order" || body.action === "orderAlerts") {
    if (body.demoId !== demoId) problem = "登入狀態已改變，請重新確認";
    else if (body.action === "order") {
      if (!body.command || typeof body.command.op !== "string")
        problem = "請確認工單內容";
      else problem = changeOrder(book, member.mileage, body.command);
    } else if (!member.linked || typeof body.enable !== "boolean")
      problem = "請先模擬綁定 LINE";
    else book.orderAlerts = body.enable;
  } else if (!["login", "read"].includes(body.action)) {
    message = applyEvent(member, body.action, body.index, body.km);
    if (!member.linked) {
      book.orderAlerts = false;
      book.alerts = [];
    }
  }
  const response = NextResponse.json(
    { member, book, demoId, message, problem },
    { headers, status: problem ? 409 : 200 },
  );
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
