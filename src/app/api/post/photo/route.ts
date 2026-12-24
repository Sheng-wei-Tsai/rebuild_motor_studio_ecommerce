import { JournalError } from "@/lib/journal/types";
import { forPhone, reply } from "@/lib/post/http";
import { isPostType, receivePhoto } from "@/lib/post/service";

export const maxDuration = 60;

/** Vercel cuts requests off at 4.5 MB. The page resizes photos well below that. */
const MAX_BYTES = 4_400_000;

/** One photo per request, as the raw body, so a dropped connection costs one photo. */
export async function POST(request: Request) {
  return forPhone(request, async () => {
    const q = new URL(request.url).searchParams;
    const type = q.get("type");
    if (!isPostType(type)) throw new JournalError("invalid_input", "請重新選擇要發什麼。");
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) throw new JournalError("invalid_input", "這張照片太大，請改用 LINE 傳。");
    const data = Buffer.from(await request.arrayBuffer());
    if (data.length > MAX_BYTES) throw new JournalError("invalid_input", "這張照片太大，請改用 LINE 傳。");
    const at = Number(q.get("at"));
    return reply(
      await receivePhoto({
        type, id: q.get("id") ?? undefined, batch: q.get("batch") ?? "", day: q.get("day") ?? "", photo: q.get("photo") ?? "",
        index: Math.max(0, Math.min(999, Math.trunc(Number(q.get("index"))) || 0)),
        sentAt: Math.abs(at - Date.now()) < 30 * 86_400_000 ? at : Date.now(),
        data, mimeType: (request.headers.get("content-type") ?? "").split(";")[0],
      }),
    );
  });
}
