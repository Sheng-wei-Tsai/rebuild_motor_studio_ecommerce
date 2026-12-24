# LINE 官方帳號＋維修日誌 設定指南

師傅收工前用 **LINE 傳照片**或 **iPhone 捷徑選相簿照片**，系統會：

1. 清除照片的 GPS／EXIF／XMP／IPTC 資料（只保留「方向」，避免直式照片躺著）。
2. 依台北日期收進當天草稿，用一句施工說明產生 SEO 文章與 IG 文案（不會自己加價格或沒提到的零件；車牌、電話會自動遮蔽）。
3. 在 LINE 推一張預覽卡片，店家一鍵「✅ 發布到官網」，文章立刻出現在 `/journal`。

所有規則遵守 [`docs/service-privacy.md`](./service-privacy.md)：先驗證 LINE 簽章、事件去重、提醒與優惠預設關閉、資料表預設拒絕存取。

---

## 0. 環境變數一覽

| 變數 | 用途 | 未設定時 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 正式網址（https），用於 LINE 卡片、sitemap | 預設 `http://localhost:3000` |
| `LINE_CHANNEL_SECRET` | 驗證 webhook 簽章 | `/api/line/webhook` 回 503 |
| `LINE_CHANNEL_ACCESS_TOKEN` | 回覆、推播、下載照片、部署圖文選單 | 不回覆／不推播 |
| `LINE_OWNER_USER_IDS` | 店家 LINE userId（逗號分隔） | 所有人都視為車主，不會建立草稿 |
| `LINE_OFFICIAL_ACCOUNT_ID` | 官網「加入 LINE」按鈕，填已確認的官方帳號 ID（含 `@`） | 不顯示加好友按鈕，改為致電門市 |
| `DEMO_PAGES_ENABLED`（選用） | 只有填 `true` 才在本機正式模式預覽模擬頁。Vercel Production 一律關閉 | 開發與測試開啟，其他環境回 404 |
| `JOURNAL_SHORTCUT_TOKEN` | iPhone 捷徑上傳用 Bearer 權杖 | `/api/journal/shortcut-upload` 回 503 |
| `JOURNAL_ADMIN_TOKEN` | `/admin/journal` 後台登入權杖 | 正式環境回 503；本機需按「示範登入」 |
| `SUPABASE_URL`／`SUPABASE_SERVICE_ROLE_KEY` | 永久儲存（Postgres＋Storage） | 改用伺服器記憶體（重啟即清空，只適合本機） |
| `GEMINI_API_KEY`（選用） | 用 Gemini 潤飾文案 | 使用內建文案產生器 |
| `GOOGLE_PLACES_ID`／`GOOGLE_PLACES_API_KEY`（選用） | 官網即時顯示 Google 地圖評分與評論（第 6 節） | 只顯示前往 Google 地圖的按鈕，不列數字 |
| `GOOGLE_REVIEW_URL`／`GOOGLE_MAPS_URL`（選用） | Google 商家的評論短網址／地圖連結（https） | 依 Place ID 或店名地址產生連結 |

權杖請用 `openssl rand -hex 32` 產生，只放在 Vercel 環境變數，**不要**放進 Git 或聊天工具。

> 正式環境務必設定 Supabase。沒有 Supabase 時資料只存在單一伺服器的記憶體裡，Vercel 重新部署或冷啟動就會消失。

---

## 1. LINE Developers Console

1. 到 <https://developers.line.biz/console/> → 選擇（或建立）Provider → 好發達車業的 **Messaging API channel**。
2. **Basic settings** → 複製 `Channel secret` → 設為 `LINE_CHANNEL_SECRET`。
3. **Messaging API** 分頁：
   - `Channel access token (long-lived)` → Issue → 設為 `LINE_CHANNEL_ACCESS_TOKEN`。
   - **Webhook URL**：`https://<你的網域>/api/line/webhook` → Update → **Verify**（應顯示 Success）。
   - 開啟 **Use webhook**。
   - 到 LINE Official Account Manager 關閉「自動回應訊息」與「加入好友的歡迎訊息」，避免和系統回覆重複。
4. 部署（Vercel 重新部署讓環境變數生效）。
5. **取得店家 userId**：用店家（師傅）自己的手機加入官方帳號，傳 `我的ID`，機器人會回覆你的 `U...` 開頭 userId。
   - 只會回覆「傳訊者自己」的 ID，不會透露其他人。
   - 把它設到 `LINE_OWNER_USER_IDS`（多位師傅用逗號分隔），再重新部署。
6. 測試：店家傳一張照片 → 收到「已收第 1 張（已清除 GPS 定位）…」。一般車主傳訊只會收到選單導引，**不會**觸發任何草稿動作。

### 店家在 LINE 的操作

| 操作 | 結果 |
|---|---|
| 傳照片（可一次多張） | 加入今天（台北日期）的草稿 |
| 輸入一句施工說明，例如「JET SL 換機油、傳動清潔」 | 產生文章＋IG 文案，回覆預覽卡片 |
| `預覽`／`整理` | 重新產生預覽卡片 |
| `發布` | 發布最新預覽到官網，回覆 `/journal/<slug>` 網址 |
| `取消` | 取消目前草稿（照片不會公開） |
| `說明` | 顯示指令列表 |

預覽卡片按鈕：**✅ 發布到官網**、**📣 發布官網＋排程 IG**（官網立即上線，IG 標記為待發布，Stage C 接上後自動發）、**✏️ 重新整理文案**、**🗑️ 取消草稿**。
按下發布即代表店家已確認照片「未露出客人車牌與人臉」。

### 圖文選單（Rich Menu）

```bash
# 先檢查（不呼叫 LINE API）
NEXT_PUBLIC_SITE_URL=https://你的網域 node scripts/deploy-line-rich-menu.mjs --dry-run

# 正式部署：建立選單 → 上傳 public/line/rich-menu.png → 設為預設
NEXT_PUBLIC_SITE_URL=https://你的網域 LINE_CHANNEL_ACCESS_TOKEN=... node scripts/deploy-line-rich-menu.mjs
```

六格連結對應圖片上的文字：預約進廠 `/booking`、車況快篩 `/check`、維修日誌 `/journal`、保養指南 `/guide`、服務項目 `/services`、聯絡門市 `/contact`。
要換格子時，先改 `src/app/line/LineMenu.tsx`，在本機執行 `npm run dev -- --hostname 127.0.0.1 --port 3134`，用 `node scripts/export-rich-menu.mjs` 重新輸出圖片與 JSON，再同步修改部署腳本的 `SLOTS`。
`--dry-run` 會檢查六格不重疊、連結頁面存在，並拒絕模擬頁（正式環境為 404）。正式部署會拒絕 `example.com`／`localhost` 等佔位網域。

---

## 2. Supabase

1. Supabase Dashboard → SQL Editor，執行 [`supabase/migrations/002_line_and_journal.sql`](../supabase/migrations/002_line_and_journal.sql)（或 `npm run db:migrate`）。
   - 四張表全部啟用 RLS：`line_webhook_events`、`line_bindings` 完全拒絕 anon／authenticated；`journal_drafts`、`journal_photos` 只開放讀取 **已發布** 的文章與照片。
2. Storage → New bucket：名稱 `journal-photos`，勾選 **Public**。不要新增任何允許 anon 寫入的 policy（寫入只由伺服器的 service_role 執行）。
   也可以在 SQL Editor 執行：
   ```sql
   insert into storage.buckets (id, name, public) values ('journal-photos', 'journal-photos', true)
   on conflict (id) do nothing;
   ```
3. 在 Vercel 設定 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`（service role key 只能放後端）。
4. 照片路徑是隨機 ID，且上傳前已清除 EXIF/GPS。注意：公開 bucket 中「未發布」照片只要知道網址也能讀取，所以發布前仍請在後台移除拍到車牌或人臉的照片。

---

## 3. iPhone 捷徑（Shortcuts）完整設定

目標：在相簿選照片 → 一鍵上傳 → LINE 收到預覽卡片 → 點「✅ 發布到官網」。

先在 Vercel 設定 `JOURNAL_SHORTCUT_TOKEN`（例如 `openssl rand -hex 32` 的結果）並重新部署。

在 iPhone 開啟「捷徑」App → 右上角 **＋** 新增捷徑，命名「好發達日誌」，依序加入動作：

1. **選取照片**（Select Photos）→ 展開，開啟「選取多個」。
2. **調整影像大小**（Resize Image）→ 寬度 `1600`，高度「自動」。
   （Vercel 單次請求上限約 4.5 MB，縮圖可避免上傳失敗。）
3. **轉換影像**（Convert Image）→ 格式 **JPEG**，品質約 `0.8`，**關閉「保留詮釋資料」**。
   （iPhone 預設 HEIC，伺服器只收 JPEG／PNG／WebP。關閉詮釋資料是雙重保險，伺服器仍會再清一次 GPS。）
4. **要求輸入**（Ask for Input）→ 類型「文字」，提示「施工說明（例：JET SL 換機油、傳動清潔）」。
5. **重複每個項目**（Repeat with Each）→ 輸入選「轉換後的影像」，在迴圈內加入：
   - **取得 URL 內容**（Get Contents of URL）
     - URL：`https://<你的網域>/api/journal/shortcut-upload`
     - 方法：`POST`
     - 標頭：新增 `Authorization`，值 `Bearer <JOURNAL_SHORTCUT_TOKEN>`
     - 請求本文：**表單**（Form）
       - `photos` → 類型「檔案」→ 值選「重複項目」
       - `note` → 類型「文字」→ 值選「要求輸入」的結果
6. 迴圈結束後加入 **取得字典值**（Get Dictionary Value）→ 鍵 `title`，再加 **顯示通知**（Show Notification）顯示「已上傳：<title>」。

每張照片一次請求，同一天的照片會進同一份草稿；說明重複傳送不影響內容判讀，若想避免重複，可只在第一圈附 `note`（用「如果」判斷「重複索引 = 1」）。

選用欄位：`bike_model`（例如 `迪爵`）、`batch_date`（`YYYY-MM-DD`，預設台北今天）。

**成功回應：**
```json
{ "ok": true, "draftId": "jd_...", "photoCount": 3, "status": "preview_ready",
  "title": "JET SL 換機油＋傳動清潔｜天母機車行 好發達車業",
  "previewUrl": "https://<你的網域>/admin/journal?draft=jd_...", "lineNotified": true }
```
`lineNotified: true` 表示已推播預覽卡片到 `LINE_OWNER_USER_IDS`，在 LINE 點「✅ 發布到官網」即可。若 LINE 尚未設定，也可以開 `previewUrl` 在後台發布。

**也支援 JSON：** `Content-Type: application/json`，本文 `{"note":"...","photos":[{"filename":"a.jpg","mimeType":"image/jpeg","dataBase64":"..."}]}`。

錯誤碼：`401` 權杖錯誤、`503` 伺服器未設定權杖、`415` 本文格式不對、`422` 照片全部被拒（例如 HEIC 或超過 10 MB）。

用終端機測試：
```bash
curl -X POST https://<你的網域>/api/journal/shortcut-upload \
  -H "Authorization: Bearer $JOURNAL_SHORTCUT_TOKEN" \
  -F "photos=@IMG_0001.jpg;type=image/jpeg" --form-string "note=迪爵 換機油"
```

---

## 4. 後台 `/admin/journal`

- 正式環境設定 `JOURNAL_ADMIN_TOKEN` 後，用權杖登入（httpOnly、SameSite=Strict cookie，8 小時有效）；程式也可用 `Authorization: Bearer <JOURNAL_ADMIN_TOKEN>` 呼叫 `/api/admin/journal`。
- 正式環境未設定權杖 → 後台與 API 一律回 `503`，不會開放匿名操作。
- 本機／測試環境未設定權杖 → 必須按「示範登入」才能操作。
- 功能：檢視 LINE／捷徑／後台上傳的草稿、逐張檢查已清除 EXIF 的照片並移除不適合的照片、勾選「已確認無車牌與人臉」（未勾選不能發布）、編輯標題／摘要／內文／IG 文案、**一鍵複製 IG 文案＋Hashtags**、發布、取消、快速測試上傳。

---

## 5. Stage C：Instagram Graph API（準備中）

- 資料表已預留 `ig_caption`、`ig_hashtags`、`ig_status`（`not_configured`／`pending`／`published`／`skipped`／`failed`）、`ig_media_id`。
- 現在按「📣 發布官網＋排程 IG」會把 `ig_status` 設為 `pending`。
- 接上 IG 前，可在後台按「複製 IG 文案＋Hashtags」手動貼到 Instagram。
- Stage C 需要：IG 專業帳號連結 Facebook 粉專、Meta App 審核 `instagram_content_publish` 權限、長效權杖。之後新增排程工作讀取 `ig_status = 'pending'` 的文章，用公開照片網址（Supabase Storage）呼叫 `/{ig-user-id}/media` → `/media_publish`，成功寫回 `ig_media_id` 與 `published`。

---

## 6. Google 地圖評價、評論回覆與免費管道成效（約 3 分鐘）

### 6.1 取得 Place ID

1. 開啟 Google 的 [Place ID Finder](https://developers.google.com/maps/documentation/places/web-service/place-id)。
2. 搜尋「好發達車業 天母東路8巷99號」，**核對店名與地址**，複製 `ChIJ...` 開頭的 Place ID，設為 `GOOGLE_PLACES_ID`。

### 6.2 取得 Places API (New) 金鑰

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立專案並連結帳單帳戶（Google 要求綁定付款方式）。
2. **API 和服務 → 程式庫** → 搜尋 **Places API (New)** → 啟用。舊版「Places API」不適用。
3. **憑證 → 建立憑證 → API 金鑰**。「API 限制」只勾 **Places API (New)**。金鑰只在伺服器使用，請勿加上 `NEXT_PUBLIC_`，也不要設定「HTTP 參照網址」限制，否則伺服器會被拒絕。
4. 設為 `GOOGLE_PLACES_API_KEY`，在 Vercel **重新部署**。

**費用**：讀取評論屬於「Place Details Enterprise + Atmosphere」，目前每月前 1,000 次免費。網站每小時最多更新一次，一份快取每月約 744 次。多個部署環境（例如 Preview）或伺服器重啟會增加次數，所以：

- 只在 Production 設定金鑰。
- 到 **Places API (New) → 配額** 把 Place Details 每日上限設為 30 次左右，確保不會超出免費額度。達到上限時，網站會自動改為只顯示地圖按鈕。
- 費率可能調整，請以 [Google 官方價目表](https://developers.google.com/maps/billing-and-pricing/pricing) 為準。

### 6.3 取得評論短網址

Google 搜尋「我的商家」→ **要求評論**（Ask for reviews）→ 複製連結，設為 `GOOGLE_REVIEW_URL`。未設定時會用 Place ID 自動產生。

到 `/admin/marketing` 確認狀態為「已連線」。評分與則數直接來自 Google，不能手動填寫。

### 6.4 啟用成效統計

在 Supabase SQL Editor 執行 [`supabase/migrations/003_marketing_events.sql`](../supabase/migrations/003_marketing_events.sql)（或 `npm run db:migrate`）。資料表只存「日期、管道、事件、次數」，anon／authenticated 一律拒絕。

### 6.5 日常使用 `/admin/marketing`

- 登入方式與 `/admin/journal` 相同（`JOURNAL_ADMIN_TOKEN`）。
- **評論回覆**：貼上評論 → 產生草稿 → 核對、修改 → 複製，再自行貼到 Google 商家。系統不會自動送出。
- **管道連結**：選頁面與管道 → 複製，放到 Google 商家檔案、IG 自介、Threads 或 LINE 圖文選單。
- **交車感謝卡片**：`buildDeliveryThanksFlex()` 目前只產生 LINE 訊息內容，尚未接上自動發送。之後接上時，只能發給已加入官方帳號並同意接收的車主。
- 不要用折扣、贈品交換評論，也不要只請滿意的客人留評，兩者都違反 Google 政策。

---

## 隱私提醒

- 評論回覆助理會先遮蔽車牌、電話、信箱與證號。啟用 `GEMINI_API_KEY` 時，遮蔽後的評論與評論者名稱會送到 Google 產生草稿。
- 官網顯示 Google 評論時，評論者頭像直接由 Google 伺服器載入。

- 啟用 `GEMINI_API_KEY` 代表施工說明（已遮蔽車牌與電話）會送到 Google 產生文案；不需要可留空。
- 日誌只記錄事件類型，不記錄請求內容、userId 或憑證。
- 公開文章前，請確認照片沒有客人車牌、人臉或可辨識的私人物品。
