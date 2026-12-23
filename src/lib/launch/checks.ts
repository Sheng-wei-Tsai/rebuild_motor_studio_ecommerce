import { shopInfo } from "@/lib/data";

const settings = [
  "NEXT_PUBLIC_SITE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
  "LINE_CHANNEL_SECRET", "LINE_CHANNEL_ACCESS_TOKEN", "LINE_OFFICIAL_ACCOUNT_ID",
  "LINE_OWNER_USER_IDS", "JOURNAL_SHORTCUT_TOKEN", "JOURNAL_ADMIN_TOKEN",
  "GEMINI_API_KEY", "SHOP_SOCIAL_URLS", "GOOGLE_PLACES_ID", "GOOGLE_PLACES_API_KEY",
  "GOOGLE_REVIEW_URL", "GOOGLE_MAPS_URL", "NOTIFICATION_EMAIL_TO", "NOTIFICATION_EMAIL_FROM",
] as const;

const tables = {
  "001": ["material_parts", "material_fitments", "material_movements"],
  "002": ["line_webhook_events", "line_bindings", "journal_drafts", "journal_photos"],
  "003": ["marketing_channel_events"],
};

const supabaseDocs = "https://supabase.com/docs/guides/database/postgres/row-level-security";
const lineDocs = "https://developers.line.biz/en/docs/messaging-api/receiving-messages/";
const placesDocs = "https://developers.google.com/maps/documentation/places/web-service/place-details";
type Status = "就緒" | "未設定" | "連線失敗" | "資料表缺少";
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
      if (res.ok) return row(name, "就緒", "確認 RLS 與 migration 紀錄。", docs);
      const { code } = await res.json();
      return code === "PGRST205" || code === "42P01"
        ? row(name, "資料表缺少", `核對 migration ${probe.version} 紀錄與 schema 快取，經核准後再補。勿刪表重建。`, docs)
        : failed;
    } catch {
      return failed;
    }
  });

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
  checks.push(...await Promise.all([...database, ...line]));
  const seen = runtime.hfdPlaces;
  const mode = seen && Date.now() - seen.at < (seen.mode === "google" ? 3600000 : 60000) ? seen.mode : null;
  if (!configured.GOOGLE_PLACES_ID || !configured.GOOGLE_PLACES_API_KEY)
    checks.push(row("Google Places · fallback", "未設定", "補上地點 ID、API 金鑰並設定每日配額。", placesDocs));
  else if (mode === "fallback")
    checks.push(row("Google Places · fallback", "連線失敗", "檢查配額、地點與 API 權限。", placesDocs));
  else
    checks.push(row("Google Places", "就緒", mode === "google" ? "最近顯示 Google 評分，請留意配額。" : "設定齊全，本執行個體尚無近期顯示紀錄。請核對前台。", placesDocs));
  checks.push(row("Instagram · #P7-4", "未設定",
    "連結 IG 專業帳號與 Facebook 粉專、申請 Meta App 的 instagram_content_publish 審核，備妥 IG user ID、長效權杖、CRON_SECRET、Supabase 002 與公開 journal-photos。自動發布待開發。",
    "https://developers.facebook.com/docs/instagram-platform/content-publishing/"));
  return { configured, checks };
}
