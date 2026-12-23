import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { diagnose, type CheckInput } from "@/lib/check/diagnose";
import { LIMITS, SYMPTOMS, cleanBike, type Symptom } from "@/lib/check/options";
import { createRateLimiter } from "@/lib/check/rate-limit";

const MAX_BODY = 4096;
const headers = { "cache-control": "no-store" };
const allow = createRateLimiter({ limit: 20, windowMs: 60_000, maxKeys: 5000 });

// Addresses are kept only as a hash with a per-process salt, in memory.
const salt = randomBytes(16);
function clientKey(request: Request): string {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  return createHash("sha256").update(salt).update(address).digest("base64");
}

const fail = (error: string, status = 400, extra: Record<string, string> = {}) =>
  NextResponse.json({ error }, { status, headers: { ...headers, ...extra } });

function parse(body: unknown): CheckInput | string {
  if (!body || typeof body !== "object") return "資料格式不正確。";
  const { bikeModel, mileageKm, symptoms, note } = body as Record<string, unknown>;
  if (typeof bikeModel !== "string" || bikeModel.length > LIMITS.bike || !cleanBike(bikeModel))
    return `請填寫車款（${LIMITS.bike} 字以內，不要填車牌）。`;
  if (!Array.isArray(symptoms) || symptoms.length < 1 || symptoms.length > SYMPTOMS.length || !symptoms.every((s) => SYMPTOMS.includes(s)))
    return "請至少選一個症狀。";
  if (mileageKm !== undefined && !(Number.isInteger(mileageKm) && (mileageKm as number) >= 0 && (mileageKm as number) <= LIMITS.mileageKm))
    return "里程請填 0 到 999,999 的整數。";
  if (note !== undefined && (typeof note !== "string" || note.length > LIMITS.note)) return `補充說明請在 ${LIMITS.note} 字以內。`;
  return { bikeModel, symptoms: symptoms as Symptom[], mileageKm: mileageKm as number | undefined, note };
}

/** Public symptom check. Nothing the rider sends is stored or logged. */
export async function POST(request: Request) {
  if (!allow(clientKey(request))) return fail("查詢次數太多，請一分鐘後再試，或直接來電。", 429, { "retry-after": "60" });
  if (Number(request.headers.get("content-length")) > MAX_BODY) return fail("資料太長。");
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return fail("資料太長。");
    body = JSON.parse(text);
  } catch {
    return fail("資料格式不正確。");
  }
  const input = parse(body);
  if (typeof input === "string") return fail(input);
  try {
    return NextResponse.json(await diagnose(input), { headers });
  } catch {
    return fail("暫時無法查詢，請稍後再試或直接來電。", 500);
  }
}
