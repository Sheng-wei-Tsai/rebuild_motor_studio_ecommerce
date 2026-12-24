// Work nobody is waiting for: Instagram retries and token renewal, the shared
// folder, photos whose server stopped half way.
//
// The daily cron in vercel.json is the floor. The free Vercel plan allows no more
// than that, so anything the shop does (a LINE message, the phone page) also sets
// it off, at most once every ten minutes.

import { renewToken } from "@/lib/instagram/account";
import { runInstagram, tidyInstagram } from "@/lib/instagram/queue";
import { runImport, type ImportResult } from "@/lib/import/run";
import { notifyOwners, text } from "@/lib/line/client";
import { forgetOldEvents, onlyOnce } from "@/lib/line/events";
import { rescuePhotos } from "@/lib/line/webhook";

const step = async <T>(name: string, run: () => Promise<T>): Promise<T | "failed"> => {
  try {
    return await run();
  } catch (error) {
    console.error(`sync step failed: ${name}:`, error instanceof Error ? error.name : "error");
    return "failed";
  }
};

export async function runSync(budgetMs: number) {
  const photos = await step("photos", () => rescuePhotos({}));
  const token = await step("token", async () => {
    const problem = await renewToken();
    // Said once a day at most, until it is fixed.
    if (problem && (await onlyOnce(`token:${new Date().toISOString().slice(0, 10)}`))) await notifyOwners([text(`⚠️ ${problem}`)]);
    return problem ? "problem" : "ok";
  });
  const [instagram, album] = await Promise.all([
    step("instagram", async () => {
      await tidyInstagram();
      return (await runInstagram({ budgetMs, tell: true })).length;
    }),
    step("album", () => runImport({ budgetMs })),
  ]);
  await step("cleanup", forgetOldEvents);
  return { photos, token, instagram, album: album as ImportResult | "failed" };
}

/** For after(): never throws, and mostly does nothing. */
export async function nudgeSync(budgetMs = 25_000): Promise<void> {
  try {
    if (await onlyOnce(`nudge:${Math.floor(Date.now() / 600_000)}`)) await runSync(budgetMs);
  } catch {
    console.error("sync nudge failed");
  }
}
