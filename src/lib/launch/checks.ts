import { shopInfo } from "@/lib/data";
import { adminMode } from "@/lib/admin/config";
import { driveConfig } from "@/lib/import/drive";

const settings = [
  "NEXT_PUBLIC_SITE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
  "LINE_CHANNEL_SECRET", "LINE_CHANNEL_ACCESS_TOKEN", "LINE_OFFICIAL_ACCOUNT_ID",
  "LINE_OWNER_USER_IDS", "LINE_STAFF_GROUP_IDS", "JOURNAL_SHORTCUT_TOKEN", "ADMIN_RP_ID", "ADMIN_ORIGIN",
  "GEMINI_API_KEY", "SHOP_SOCIAL_URLS", "GOOGLE_PLACES_ID", "GOOGLE_PLACES_API_KEY",
  "GOOGLE_REVIEW_URL", "GOOGLE_MAPS_URL", "NOTIFICATION_EMAIL_TO", "NOTIFICATION_EMAIL_FROM",
  "INSTAGRAM_PUBLISH_ENABLED", "INSTAGRAM_ACCESS_TOKEN", "GOOGLE_DRIVE_FOLDER_ID", "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_SERVICE_ACCOUNT_KEY", "CRON_SECRET",
] as const;

const tables = {
  "001": ["material_parts", "material_fitments", "material_movements"],
  "002": ["line_webhook_events", "line_bindings", "journal_drafts", "journal_photos"],
  "003": ["marketing_channel_events"],
  "005": ["bookings"],
  "006": ["line_sessions", "vehicles", "vehicle_photos", "instagram_posts", "instagram_account", "post_devices", "post_links", "album_items"],
  "008": ["admin_people", "admin_passkeys", "admin_sessions", "admin_codes", "admin_challenges", "admin_audit"],
};

const supabaseDocs = "https://supabase.com/docs/guides/database/postgres/row-level-security";
const lineDocs = "https://developers.line.biz/en/docs/messaging-api/receiving-messages/";
const placesDocs = "https://developers.google.com/maps/documentation/places/web-service/place-details";
type Status = "就緒" | "未設定" | "連線失敗" | "資料表缺少" | "欄位缺少";
type Check = { name: string; status: Status; next: string; docs: string };
type Env = Record<string, string | undefined>;

// The reviews cache has no read-only peek. Observe its public render result,
// without triggering a paid cache fill or storing any review or configuration.
const runtime = globalThis as typeof globalThis & {
  hfdPlaces?: { mode: "google" | "fallback"; at: number };
};
export function observePlaces(mode: "google" | "fallback") {
  runtime.hfdPlaces = { mode, at: Date.now() };
}

export async function launchChecks(env: Env = process.env, transport: typeof fetch = fetch) {
  const configured = Object.fromEntries(settings.map(key => [key, Boolean(env[key]?.trim())]));
  const checks: Check[] = [];
  const row = (name: string, status: Status, next: string, docs: string): Check =>
    ({ name, status, next, docs });
  const read = (url: string, headers: Record<string, string>) =>
    transport(url, { method: "GET", headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(2500) });
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const probes = [
    { path: "/rest/v1/", name: "Supabase", docs: supabaseDocs },
    ...Object.entries(tables).flatMap(([version, names]) =>
      names.map(table => ({
        path: `/rest/v1/${table}?limit=0`, name: `${version} · ${table}`, version, docs: supabaseDocs,
      }))),
    { path: "/rest/v1/bookings?select=phone_key&limit=0", name: "010 · bookings.phone_key",
      version: "010", column: "phone_key", docs: supabaseDocs },
    { path: "/storage/v1/bucket/journal-photos", name: "journal-photos",
      docs: "https://supabase.com/docs/guides/storage/buckets/creating-buckets" },
  ];
  const database = probes.map(async (probe): Promise<Check> => {
    const { path, name, docs } = probe;
    if (!url || !key) return row(name, "未設定", "補齊 Supabase 網址及伺服器金鑰。", docs);
    const failed = row(name, "連線失敗", "確認專案未暫停、金鑰有效及 API 權限。", docs);
    try {
      const res = await read(url + path, { apikey: key, Authorization: `Bearer ${key}` });
      if (name === "Supabase") {
        return res.ok ? row(name, "就緒", "繼續核對各表與儲存空間。", docs) : failed;
      }
      if (name === "journal-photos") {
        if (res.status === 404) return row(name, "未設定", "建立公開 bucket，只允許伺服器寫入。", docs);
        const bucket = await res.json();
        if (Number(bucket.statusCode) === 404 || (res.ok && bucket.public === false))
          return row(name, "未設定", "建立公開 bucket，只允許伺服器寫入。", docs);
        return res.ok && bucket.public === true ? row(name, "就緒", "發布前檢查照片隱私。", docs) : failed;
      }
      if (!("version" in probe)) return failed;
      // Zero-row reads only. Success bodies are discarded so booking rows never enter the report.
      if (res.ok) return row(name, "就緒", "確認 RLS 與 migration 紀錄。", docs);
      const { code } = await res.json();
      if (code === "PGRST205" || code === "42P01")
        return row(name, "資料表缺少", `核對 migration ${probe.version === "010" ? "005" : probe.version} 紀錄與 schema 快取，經核准後再補。勿刪表重建。`, docs);
      if ("column" in probe && (code === "PGRST204" || code === "42703"))
        return row(name, "欄位缺少", "核對 migration 010 是否已加上 phone_key。舊版 bookings 表仍在，勿刪表重建。資料表可讀仍須另核對 RLS。", docs);
      return failed;
    } catch {
      return failed;
    }
  });

  // The token itself is renewed into instagram_account, so its end date is there, not in the settings.
  const instagram = async (): Promise<Check> => {
    const name = "Instagram · #P7-4";
    const docs = "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing/";
    const site = /^https:\/\/(?!localhost|127\.|example\.)/.test(env.NEXT_PUBLIC_SITE_URL?.trim() ?? "");
    if (!configured.INSTAGRAM_ACCESS_TOKEN || env.INSTAGRAM_PUBLISH_ENABLED !== "true" || !site || !url || !key)
      return row(name, "未設定", "備妥 IG 專業帳號、含 instagram_business_content_publish 的長效權杖、公開 https 網址與 Supabase 006，再把 INSTAGRAM_PUBLISH_ENABLED 設為 true。只發自己的帳號不需送審，也不需粉專。", docs);
    try {
      const res = await read(`${url}/rest/v1/instagram_account?select=expires_at&limit=1`, { apikey: key, Authorization: `Bearer ${key}` });
      const [saved] = res.ok ? await res.json() : [];
      if (!res.ok) return row(name, "連線失敗", "讀不到帳號資料表，請先確認 Supabase 006。", docs);
      if (!saved) return row(name, "就緒", "設定齊全，發第一篇時會確認帳號。", docs);
      return Date.parse(saved.expires_at) > Date.now()
        ? row(name, "就緒", "權杖有效，會自動更新。發文結果看 /admin/journal 與 /admin/vehicles。", docs)
        : row(name, "連線失敗", "權杖已過期，請重新產生並更新 INSTAGRAM_ACCESS_TOKEN。", docs);
    } catch {
      return row(name, "連線失敗", "確認 Supabase 連線。", docs);
    }
  };

  const line = [
    { name: "LINE Bot 與公開 ID", endpoint: "info" },
    { name: "LINE Webhook", endpoint: "channel/webhook/endpoint" },
  ].map(async ({ name, endpoint }): Promise<Check> => {
    const access = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
    if (!access) return row(name, "未設定", "設定 Messaging API 存取權杖。", lineDocs);
    const failed = row(name, "連線失敗", "確認 Messaging API 權杖及連線。", lineDocs);
    try {
      const res = await read("https://api.line.me/v2/bot/" + endpoint,
        { Authorization: `Bearer ${access}` });
      if (!res.ok) return failed;
      const data = await res.json();
      if (endpoint !== "info") {
        const site = env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
        return site && data.active === true && data.endpoint === site + "/api/line/webhook" && configured.LINE_CHANNEL_SECRET
          ? row(name, "就緒", "另行驗證簽章與收件。", lineDocs)
          : row(name, "未設定", "確認正式網址與簽章密鑰，啟用本站 /api/line/webhook。", lineDocs);
      }
      const id = (env.LINE_OFFICIAL_ACCOUNT_ID || shopInfo.lineOfficialId).trim();
      if (!data.basicId) return failed;
      return id && (id === data.basicId || id === data.premiumId)
        ? row(name, "就緒", "公開 ID 相符，請再確認店主白名單。", lineDocs)
        : row(name, "未設定", "公開 ID 不符，請核對官方帳號與 LINE_OFFICIAL_ACCOUNT_ID。", lineDocs);
    } catch {
      return failed;
    }
  });
  // Settings and tables can be right while nobody can sign in yet.
  const phones = async (): Promise<Check> => {
    const name = "後台登入 · 手機";
    const docs = "https://www.w3.org/TR/webauthn-3/";
    if (adminMode(env) !== "passkey" || !url || !key) return row(name, "未設定", "後台要有自己的網址，不能和官網（NEXT_PUBLIC_SITE_URL）同一個。設定 ADMIN_ORIGIN 與 ADMIN_RP_ID，套用 008，重新部署，再用 npm run admin:setup 加入第一支手機。", docs);
    try {
      const res = await read(`${url}/rest/v1/admin_passkeys?select=id&revoked_at=is.null&rp_id=eq.${encodeURIComponent(env.ADMIN_RP_ID!.trim())}&limit=3`, { apikey: key, Authorization: `Bearer ${key}` });
      if (!res.ok) return row(name, "連線失敗", "讀不到登入手機名單，請先確認 008。", docs);
      const count = ((await res.json()) as unknown[]).length;
      return count > 1 ? row(name, "就緒", "兩支以上手機可以登入。備用代碼請印出收好。", docs)
        : row(name, "未設定", count ? "只有一支手機能登入。請再加一支，並印出備用代碼，手機不見才進得去。" : "還沒有手機能登入。請執行 npm run admin:setup。", docs);
    } catch {
      return row(name, "連線失敗", "確認 Supabase 連線。", docs);
    }
  };
  checks.push(...await Promise.all([...database, ...line, phones()]));
  const seen = runtime.hfdPlaces;
  const mode = seen && Date.now() - seen.at < (seen.mode === "google" ? 3600000 : 60000) ? seen.mode : null;
  if (!configured.GOOGLE_PLACES_ID || !configured.GOOGLE_PLACES_API_KEY)
    checks.push(row("Google Places · fallback", "未設定", "補上地點 ID、API 金鑰並設定每日配額。", placesDocs));
  else if (mode === "fallback")
    checks.push(row("Google Places · fallback", "連線失敗", "檢查配額、地點與 API 權限。", placesDocs));
  else
    checks.push(row("Google Places", "就緒", mode === "google" ? "最近顯示 Google 評分，請留意配額。" : "設定齊全，本執行個體尚無近期顯示紀錄。請核對前台。", placesDocs));
  checks.push(row("共用資料夾 · 選用", driveConfig(env) ? "就緒" : "未設定",
    driveConfig(env) ? "在手機發文頁按「檢查有沒有新照片」確認讀得到。" : "不用也能發文。要用時備妥資料夾 ID、服務帳號信箱與金鑰。",
    "https://developers.google.com/workspace/drive/api/guides/about-sdk"));
  checks.push(row("每日排程", configured.CRON_SECRET ? "就緒" : "未設定",
    configured.CRON_SECRET ? "確認 /api/cron/sync 與 /api/cron/manual-sources 已在 Vercel 執行成功。" : "設定 CRON_SECRET。沒有排程，Instagram 重試與權杖更新只會在有人發文時執行。",
    "https://vercel.com/docs/cron-jobs/manage-cron-jobs"));
  checks.push(await instagram());
  return { configured, checks };
}
