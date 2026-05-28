import { NextResponse } from "next/server";
import { validateBookingRequest, type BookingRequest } from "@/lib/booking";

export async function POST(request: Request) {
  const body = await request.json() as BookingRequest;
  const result = validateBookingRequest(body);

  if (!result.ok) {
    return NextResponse.json({ ok: false, fieldErrors: result.fieldErrors }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    confirmationCode: result.value.confirmationCode,
    booking: result.value,
  });
}
