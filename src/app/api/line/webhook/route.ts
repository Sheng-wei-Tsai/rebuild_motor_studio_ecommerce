import { after } from "next/server";
import { handleLineWebhook } from "@/lib/line/webhook";
import { nudgeSync } from "@/lib/sync";

// Downloading photos and posting to Instagram happen after the answer to LINE.
export const maxDuration = 60;

// LINE Messaging API webhook. Signature is verified against the raw body
// before any event is parsed (docs/service-privacy.md).
export async function POST(request: Request) {
  return handleLineWebhook(request, {
    defer: (work) =>
      after(async () => {
        await work();
        await nudgeSync();
      }),
  });
}

export function GET() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}
