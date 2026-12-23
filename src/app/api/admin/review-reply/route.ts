import { checkAdmin, writeAllowed } from "@/lib/journal/admin-auth";
import { REVIEW_LIMITS, generateReviewReply, type Rating, type ReviewInput } from "@/lib/marketing/review-reply";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

function parse(body: unknown): ReviewInput | string {
  if (!body || typeof body !== "object") return "資料格式不正確。";
  const { reviewerName, rating, reviewText, serviceContext } = body as Record<string, unknown>;
  if (!Number.isInteger(rating) || (rating as number) < 1 || (rating as number) > 5) return "請選擇 1 到 5 顆星。";
  if (typeof reviewText !== "string" || reviewText.length > REVIEW_LIMITS.text) return `評論內容請在 ${REVIEW_LIMITS.text} 字以內。`;
  const optional = (value: unknown, max: number) => value === undefined || (typeof value === "string" && value.length <= max);
  if (!optional(reviewerName, REVIEW_LIMITS.name)) return `評論者名稱請在 ${REVIEW_LIMITS.name} 字以內。`;
  if (!optional(serviceContext, REVIEW_LIMITS.context)) return `服務備註請在 ${REVIEW_LIMITS.context} 字以內。`;
  return { rating: rating as Rating, reviewText, reviewerName: reviewerName as string | undefined, serviceContext: serviceContext as string | undefined };
}

/** Drafts a reply for the owner to check and paste. The review is not stored or logged. */
export async function POST(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return json({ error: auth.status === 503 ? "JOURNAL_ADMIN_TOKEN is not configured" : "unauthorized", mode: auth.mode }, auth.status);
  if (!writeAllowed(request, auth)) return json({ error: "forbidden" }, 403);
  const input = parse(await request.json().catch(() => null));
  if (typeof input === "string") return json({ error: input }, 400);
  return json(await generateReviewReply(input));
}
