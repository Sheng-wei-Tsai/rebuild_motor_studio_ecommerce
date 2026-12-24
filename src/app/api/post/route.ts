import { after } from "next/server";
import { importNews, runImport } from "@/lib/import/run";
import { JournalError } from "@/lib/journal/types";
import { forPhone, reply } from "@/lib/post/http";
import { postToInstagram } from "@/lib/post/publish";
import { changeItem, getItem, isPostType, overview, publishItem, writeItem, type PostForm } from "@/lib/post/service";
import { nudgeSync } from "@/lib/sync";

export const maxDuration = 60;

export async function GET(request: Request) {
  return forPhone(request, async () => {
    after(() => nudgeSync());
    const q = new URL(request.url).searchParams;
    const type = q.get("type");
    if (isPostType(type)) return reply({ item: await getItem(type, q.get("id") ?? "") });
    return reply(await overview());
  });
}

export async function POST(request: Request) {
  return forPhone(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { action, type } = body ?? {};
    const text = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string) : "");
    if (action === "import") return reply({ message: importNews(await runImport({ budgetMs: 45_000 })) });
    if (!isPostType(type)) throw new JournalError("invalid_input", "請重新選擇要發什麼。");
    const id = text("id");
    if (action === "write") return reply({ item: await writeItem(type, { id: id || undefined, batch: text("batch"), day: text("day") }, (body!.form ?? {}) as PostForm) });
    if (action === "publish") return reply({ item: await publishItem(type, id, { seen: text("seen"), instagram: body!.instagram === true, confirmPrivacy: body!.checked === true }) });
    // Asked for after publishing: the article is up already, this only reports on Instagram.
    if (action === "instagram") {
      const message = await postToInstagram(type === "journal" ? "journal" : "vehicle", id, { budgetMs: 40_000 });
      return reply({ message, item: await getItem(type, id) });
    }
    return reply({ item: await changeItem(type, id, String(action), text("photoId")) });
  });
}
