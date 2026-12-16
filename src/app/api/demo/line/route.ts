import { reserve, appointmentSlots, resetAfterOil } from "@/lib/care";
import { newBook } from "@/lib/orders";
import { floor } from "@/lib/demo-floor";
import {
  clearBays,
  operate,
  manualStock,
  inventory,
  type OperationState,
} from "@/lib/demo-operations";
import { acceptsDemo } from "@/lib/demo-request";
import { NextRequest, NextResponse } from "next/server";
import { applyEvent, newMember, type Member } from "@/lib/demo-line";

const sessions = new Map<string, OperationState & { member: Member }>();
function expire(key: string, now: number) {
  const session = sessions.get(key);
  if (session) clearBays(floor, session.demoId, now);
  sessions.delete(key);
}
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
    if (session.expires <= now) expire(key, now);
  let key = req.cookies.get(cookie)?.value ?? "";
  if (body.action === "logout") {
    expire(key, now);
    const response = NextResponse.json({ member: null }, { headers });
    response.cookies.delete(cookie);
    return response;
  }
  if (body.action === "login" && !sessions.has(key)) {
    if (sessions.size >= 500) expire(sessions.keys().next().value!, now);
    key = crypto.randomUUID();
    const member = newMember();
    sessions.set(key, {
      store: inventory(),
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
  if (
    ["order", "orderAlerts", "stock", "reserve", "cancelSlot"].includes(
      body.action,
    )
  ) {
    if (body.demoId !== demoId) problem = "登入狀態已改變，請重新確認";
    else if (body.action === "reserve" || body.action === "cancelSlot")
      problem = reserve(member, body, now);
    else if (body.action === "stock")
      problem = manualStock(session, body.stock, now);
    else if (body.action === "order") {
      if (!body.command || typeof body.command.op !== "string")
        problem = "請確認工單內容";
      else {
        problem = operate(session, floor, member.mileage, body.command, now);
        if (!problem && body.command.op === "deliver") {
          const order = session.book.orders.find(
            (o) => o.id === body.command.id,
          );
          if (order) resetAfterOil(member, order);
        }
      }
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
    {
      member,
      slots: appointmentSlots(now),
      book: session.book,
      demoId,
      message,
      problem,
      store: body.stockView === true ? session.store : undefined,
    },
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
