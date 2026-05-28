import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json() as { name?: string; phone?: string; message?: string };
  const name = body.name?.trim() ?? "";
  const phone = body.phone?.trim() ?? "";
  const message = body.message?.trim() ?? "";

  if (name.length < 2 || !/^[0-9+\-\s()]{8,20}$/.test(phone) || message.length < 5) {
    return NextResponse.json({ ok: false, error: "請填寫姓名、有效電話與訊息。" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
