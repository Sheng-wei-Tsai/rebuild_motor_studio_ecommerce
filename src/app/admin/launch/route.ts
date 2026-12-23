import { checkAdmin } from "@/lib/journal/admin-auth";
import { launchChecks } from "@/lib/launch/checks";

// A document route lets the login and unavailable views carry real HTTP statuses.
function documentResponse(content: string, status = 200) {
  return new Response(`<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>上線體檢｜好發達車業</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5f3ee;color:#202621;font:16px/1.65 system-ui,sans-serif}
main{max-width:970px;margin:auto;padding:44px 5% 80px;overflow-wrap:anywhere}
header{border-top:5px solid #a57638;padding-top:16px;font-weight:650;letter-spacing:.12em}
h1{margin:4px 0;font-size:clamp(32px,5vw,48px)}
a{color:#215c52;text-underline-offset:4px}
article,details{background:white;border-radius:10px;padding:18px;margin-top:12px}
article{display:grid;gap:8px 18px;grid-template-columns:minmax(0,1fr) auto;align-items:center}
h2,p{margin:0;font-size:1rem}
span{background:#fff0d4;color:#754100;border-radius:5px;padding:3px 9px;font-weight:bold}
span[data-ready=true]{background:#def2e9;color:#195041}
article a{justify-self:end}
summary{cursor:pointer;font-weight:bold}
li{margin:10px 0;font-size:.9rem}
ul{padding-left:18px}
@media(max-width:550px){article p{grid-column:1/-1}article a{justify-self:start}}
</style></head><body><main><header>好發達車業 ／ 店主後台</header>
<h1>上線體檢</h1>${content}</main></body></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export async function GET(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return documentResponse(auth.status === 401
    ? '<p>請先到 <a href="/admin/journal">日誌後台登入</a>，再回來重新整理。</p>'
    : "<p>後台尚未啟用，請店主完成登入設定。</p>", auth.status);

  const { checks, configured } = await launchChecks();
  const rows = checks.map(({ name, status, next, docs }) => `
    <article><h2>${escapeHtml(name)}</h2><span data-ready="${status === "就緒"}">${status}</span>
    <p>${escapeHtml(next)}</p><a href="${escapeHtml(docs)}" rel="noreferrer">查看文件 ↗</a></article>`).join("");
  const settings = Object.entries(configured).map(([key, set]) =>
    `<li>${escapeHtml(key)}　${set ? "就緒" : "未設定"}</li>`).join("");
  return documentResponse(`<p>唯讀檢查，不會變更資料或發送訊息。 <a href="/admin/launch">重新檢查</a></p>
    <details><summary>環境變數 · ${Object.values(configured).filter(Boolean).length} 項已設定</summary>
    <p>只檢查是否填寫。請在部署環境補齊所需項目後重新部署。</p>
    <a href="https://vercel.com/docs/environment-variables">環境變數設定文件 ↗</a><ul>${settings}</ul></details>${rows}`);
}
