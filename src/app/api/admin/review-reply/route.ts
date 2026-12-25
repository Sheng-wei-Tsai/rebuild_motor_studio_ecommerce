import { adminJson, forAdmin } from "@/lib/journal/admin-http";
import { REVIEW_LIMITS, generateReviewReply, type Rating, type ReviewInput } from "@/lib/marketing/review-reply";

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
  return forAdmin(request, async () => {
    const input = parse(await request.json().catch(() => null));
    return typeof input === "string" ? adminJson({ error: input }, 400) : generateReviewReply(input);
  });
}
