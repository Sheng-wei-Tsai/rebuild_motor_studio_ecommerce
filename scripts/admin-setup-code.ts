/**
 * Makes a one-time code that lets one phone join the owner's desk. For the first
 * phone, and for someone who lost every phone and the printed codes.
 *
 *   npm run admin:setup
 *
 * Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_RP_ID and ADMIN_ORIGIN from
 * the environment or .env.local, and shows which site they belong to before it asks
 * anything. The code is shown once here; the database keeps only its hash. The name
 * is typed in, so it stays out of the repository and the shell history.
 */
import { createInterface } from "node:readline/promises";
import QRCode from "qrcode";
import { passkeyConfig } from "@/lib/admin/config";
import { setupCode } from "@/lib/admin/setup";

async function main() {
  const config = passkeyConfig();
  if (!config) throw new Error("先設定 ADMIN_RP_ID 和 ADMIN_ORIGIN（說明在 docs/security.md）。");
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("沒有 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY，連不到資料庫。");
  console.log(`後台　　${config.origin}/admin\n資料庫　${new URL(process.env.SUPABASE_URL).host}\n`);
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const name = await ask.question("這支手機是誰的？輸入名字（直接按 Enter 取消）：");
  ask.close();
  if (!name.trim()) return console.log("取消了，什麼都沒有改。");
  const { code, link, minutes, known } = await setupCode(name);
  console.log(`\n${known ? "這個人已經在名單上，再加一支手機。" : "新增了這個人。"}用手機相機掃描：\n`);
  console.log(await QRCode.toString(link, { type: "terminal", small: true, errorCorrectionLevel: "M" }));
  console.log(`掃不到的話，用手機打開 ${config.origin}/admin/join，輸入代碼：\n\n    ${code}\n\n${minutes} 分鐘內有效，只能用一次。不要傳給別人。`);
}

main().catch((error: Error) => {
  console.error(`沒有成功：${error.message}`);
  process.exit(1);
});
