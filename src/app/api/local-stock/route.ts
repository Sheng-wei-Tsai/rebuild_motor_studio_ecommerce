import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { isAbsolute } from "node:path";

const sessions = new Map<string, { user: string; expires: number }>();
const failures: number[] = [];
const ttl = 15 * 60_000;

function reply(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function invoke(payload: object): Promise<{ error?: string; user?: string }> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "python3",
      ["scripts/hfd_web.py"],
      {
        timeout: 15000,
        maxBuffer: 8 * 1024 * 1024,
        env: {
          NODE_ENV: process.env.NODE_ENV,
          PATH: process.env.PATH,
          HFD_STOCK_DB: process.env.HFD_STOCK_DB,
        },
      },
      (error, stdout) => {
        if (error) return reject(error);
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(new Error("Invalid response"));
        }
      },
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(JSON.stringify(payload));
  });
}

export async function POST(request: Request) {
  const host = request.headers.get("host") ?? "";
  if (
    !process.env.HFD_STOCK_DB ||
    !isAbsolute(process.env.HFD_STOCK_DB) ||
    !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) ||
    request.headers.get("origin") !== "http://" + host ||
    request.headers.get("content-type") !== "application/json"
  ) {
    return reply({ error: "本機帳本未啟用，請參閱店主設定。" }, 403);
  }
  const raw = await request.text();
  if (raw.length > 4096) return reply({ error: "輸入過長" }, 400);
  const body = await new Response(raw).json().catch(() => null);
  if (!body || typeof body.action !== "string")
    return reply({ error: "格式錯誤" }, 400);
  const now = Date.now();
  for (const [key, entry] of sessions)
    if (entry.expires <= now) sessions.delete(key);
  const { action, token, fields } = body;
  if (action === "logout") {
    sessions.delete(token);
    return reply({});
  }
  const login = action === "login";
  const user = login ? body.user : sessions.get(token)?.user;
  if (!user || typeof user !== "string")
    return reply({ error: "請重新登入" }, 401);
  if (login) {
    if (typeof body.pin !== "string")
      return reply({ error: "請輸入 PIN" }, 400);
    while (failures.length && failures[0] <= now - 60000) failures.shift();
    if (failures.length >= 8)
      return reply({ error: "嘗試次數過多，請稍後再試" }, 429);
    failures.push(now);
  }
  try {
    const result = await invoke(
      login ? { action, user, pin: body.pin } : { action, user, fields },
    );
    if (result.error) return reply(result, login ? 401 : 400);
    if (!login) return reply(result);
    const index = failures.indexOf(now);
    if (index !== -1) failures.splice(index, 1);
    const key = randomBytes(32).toString("hex");
    sessions.set(key, { user, expires: now + ttl });
    return reply({ ...result, token: key });
  } catch {
    return reply(
      { error: "無法讀取本機帳本，請檢查檔案與 Python 環境。" },
      503,
    );
  }
}
