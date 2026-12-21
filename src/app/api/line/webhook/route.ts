import { handleLineWebhook } from "@/lib/line/webhook";

// LINE Messaging API webhook. Signature is verified against the raw body
// before any event is parsed (docs/service-privacy.md).
export async function POST(request: Request) {
  return handleLineWebhook(request);
}

export function GET() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}
