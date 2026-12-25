# 發文同步 設定指南（LINE、手機發文頁 → 官網 → Instagram）

給協助設定的人看。店裡每天怎麼用，看一頁說明 [`owner-posting-guide.md`](./owner-posting-guide.md)。

維修日誌、二手車、新車走同一條路：

1. 照片從任何一個入口進來，先清除 GPS／EXIF／XMP／IPTC、轉正，再存成一個 WebP（最長邊 2048，約為原檔的三分之二，HEIC 也一樣），相同的照片只留一份。LINE 預覽卡、分享縮圖與 Instagram 另給 JPEG。
2. 變成**草稿**。維修日誌由一句施工說明產生文章，車子由一句話讀出車名、年份、里程、價格。沒說的不猜，官網顯示「請洽門市」。
3. 店裡的人看過預覽，確認沒有車牌和人臉，按一次才公開。官網下一次開啟就是新的。
4. 有開 Instagram 的話，接著發到 IG。IG 失敗不影響官網。

所有規則遵守 [`docs/service-privacy.md`](./service-privacy.md)：先驗證 LINE 簽章、事件去重、提醒與優惠預設關閉、資料表預設拒絕存取。

---

## LINE 相簿讀不到，所以怎麼做

**LINE 沒有開放任何方法讓官方帳號讀取相簿。** 官方文件只把相簿列為群組聊天室的功能（[Group chats and multi-person chats](https://developers.line.biz/en/docs/messaging-api/group-chats/)），[Messaging API 參考文件](https://developers.line.biz/en/reference/messaging-api/)裡沒有相簿的事件或讀取方法。機器人只收得到「傳到聊天室的照片訊息」。所以我們沒有做假的相簿同步，也不使用擷取網頁的方式。

| 做法 | 誰適合 | 限制 | 狀態 |
|---|---|---|---|
| **手機發文頁 `/post`（建議）** | 每個人，iPhone 與 Android | 每支手機登入一次。iPhone 加到主畫面後要再輸入一次代碼（Apple 把主畫面 App 的登入分開存） | 已完成 |
| LINE 一對一傳照片給官方帳號 | 習慣用 LINE 的人 | LINE 會壓縮照片。照片到達的順序不固定，系統會依選取順序排回來 | 已完成 |
| LINE 員工群組 | 多人一起傳 | 一個群組只能有一個官方帳號，且要開啟「允許加入群組」。只聽 `LINE_OWNER_USER_IDS` 裡的人 | 已完成，預設關閉 |
| Google 雲端硬碟共用資料夾 | 想整批丟照片的人 | 不是即時：免費 Vercel 每天檢查一次，另外有人用 LINE 或發文頁時會順便檢查（最多每 10 分鐘一次） | 已完成，預設關閉 |
| iPhone 捷徑 | 已經在用的人 | 只有 iPhone，要貼權杖 | 保留 |
| iCloud 共享相簿 | — | Apple 沒有提供官方讀取方法 | 不做 |
| Google 相簿 | — | 2025/3/31 起不再讓程式讀取整個相簿（[公告](https://developers.google.com/photos/support/updates)），改成每次手動挑選，比發文頁還麻煩 | 不做 |

---

## 0. 環境變數一覽

| 變數 | 用途 | 未設定時 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 官網的網址（https），用於 LINE 卡片、sitemap | 預設 `http://localhost:3000` |
| `LINE_CHANNEL_SECRET` | 驗證 webhook 簽章 | `/api/line/webhook` 回 503 |
| `LINE_CHANNEL_ACCESS_TOKEN` | 回覆、推播、下載照片、部署圖文選單 | 不回覆／不推播 |
| `LINE_OWNER_USER_IDS` | 店家 LINE userId（逗號分隔） | 所有人都視為車主，不會建立草稿 |
| `LINE_STAFF_GROUP_IDS`（選用） | 員工群組 ID（逗號分隔） | 群組裡的訊息一律不理會 |
| `LINE_OFFICIAL_ACCOUNT_ID` | 官網「加入 LINE」按鈕，填已確認的官方帳號 ID（含 `@`） | 不顯示加好友按鈕，改為致電門市 |
| `DEMO_PAGES_ENABLED`（選用） | 只影響開發環境：填 `true` 以外的值就關閉模擬頁。任何正式版（含預覽部署）一律關閉 | 開發與測試開啟，其他環境回 404 |
| `JOURNAL_SHORTCUT_TOKEN` | iPhone 捷徑上傳用 Bearer 權杖 | `/api/journal/shortcut-upload` 回 503 |
| `ADMIN_ORIGIN`／`ADMIN_RP_ID` | 後台與發文頁自己的網址，不能和官網同一個。LINE、捷徑和 QR code 裡的後台與發文連結都用它，見 [`security.md`](./security.md) | 後台與發文頁在正式環境回 503，傳到 LINE 的照片仍可發文；本機按「以示範模式登入」 |
| `SUPABASE_URL`／`SUPABASE_SERVICE_ROLE_KEY` | 永久儲存（Postgres＋Storage） | 改用伺服器記憶體（重啟即清空，只適合本機） |
| `INSTAGRAM_PUBLISH_ENABLED`／`INSTAGRAM_ACCESS_TOKEN`（選用） | 自動發 IG（第 5 節）。開關要填 `true` | 不發 IG，後台仍可複製文案 |
| `GOOGLE_DRIVE_FOLDER_ID`／`GOOGLE_SERVICE_ACCOUNT_EMAIL`／`GOOGLE_SERVICE_ACCOUNT_KEY`（選用） | 共用資料夾（第 7 節） | 不檢查資料夾 |
| `CRON_SECRET` | 每日排程的驗證 | 排程回 503。IG 重試與權杖更新只在有人發文時執行 |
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
   - 開啟 **Use webhook**，並開啟 **Webhook redelivery**（網站短暫中斷時，LINE 會再送一次；系統會排除重複）。
   - 到 LINE Official Account Manager 關閉「自動回應訊息」與「加入好友的歡迎訊息」，避免和系統回覆重複。
4. 部署（Vercel 重新部署讓環境變數生效）。
5. **取得店家 userId**：用店家（師傅）自己的手機加入官方帳號，傳 `我的ID`，機器人會回覆你的 `U...` 開頭 userId。
   - 只會回覆「傳訊者自己」的 ID，不會透露其他人。
   - 把它設到 `LINE_OWNER_USER_IDS`（多位師傅用逗號分隔），再重新部署。
6. 測試：店家傳一張照片 → 收到「已收第 1 張（已清除 GPS 定位）…」。一般車主傳訊只會收到選單導引，**不會**觸發任何草稿動作。

### 店家在 LINE 的操作

| 操作 | 結果 |
|---|---|
| 傳照片（可一次多張） | 加入正在編輯的那台車，沒有的話加入今天的維修日誌 |
| `迪爵 換機油、清傳動` | 產生文章與 IG 文案，回覆預覽卡片 |
| `二手車 勁戰 125 2019 23000公里 45000元` | 開一台二手車的草稿，回覆預覽卡片，列出讀到什麼、缺什麼 |
| `新車 JET SL 158 黑 98000元` | 開一台新車的草稿 |
| `價格 42000`、`里程 21000`、`顏色 黑` | 修改正在編輯的車 |
| `原廠零件：機油濾芯 15410-XXX`、`依手冊：…` | 記到維修日誌。沒寫就不會出現 |
| `勁戰 已售出`、`勁戰 下架`、`勁戰 重新上架` | 官網立刻更新。有兩台符合時會問是哪一台 |
| `庫存` | 列出上架中的車 |
| `預覽`、`發布`、`取消` | 看預覽、發布最後看過的那張預覽、取消草稿 |
| `發文` | 手機發文頁的登入連結與 8 位數代碼（15 分鐘內有效，只能用一次） |
| `匯入` | 馬上檢查共用資料夾 |
| `說明` | 顯示指令 |

照片放錯地方時，預覽卡片上有按鈕可以把照片改放到維修日誌或車子。預覽之後又多了照片，原本的「發布」按鈕會失效，並送出新的預覽，所以沒看過的照片不會公開。

### 員工群組（選用）

1. 到 LINE Official Account Manager → 設定 → 帳號設定，開啟「允許加入群組或多人聊天室」。
2. 建立員工群組，把官方帳號加進去。一個群組只能有一個官方帳號。
3. 由 `LINE_OWNER_USER_IDS` 裡的人在群組傳「群組ID」，把收到的 ID 填到 `LINE_STAFF_GROUP_IDS`，重新部署。
4. 不在名單裡的人傳的訊息和照片都不會處理。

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

1. Supabase Dashboard → SQL Editor，執行 [`supabase/migrations/002_line_and_journal.sql`](../supabase/migrations/002_line_and_journal.sql)（或 `npm run db:migrate`），再執行 [`006_posting_and_vehicles.sql`](../supabase/migrations/006_posting_and_vehicles.sql)。
   - 006 新增車輛、手機登入、Instagram 紀錄等表，全部啟用 RLS 且沒有任何政策，只有伺服器能讀寫。同時收回匿名讀取 `journal_drafts` 與 `journal_photos` 的權限，因為這兩張表也存內部資料，而網站本來就由伺服器讀取。
   - 002 的四張表全部啟用 RLS：`line_webhook_events`、`line_bindings` 完全拒絕 anon／authenticated；`journal_drafts`、`journal_photos` 在 006 之後也不開放匿名讀取。
2. Storage → New bucket：名稱 `journal-photos`，勾選 **Public**。不要新增任何允許 anon 寫入的 policy（寫入只由伺服器的 service_role 執行）。
   也可以在 SQL Editor 執行：
   ```sql
   insert into storage.buckets (id, name, public) values ('journal-photos', 'journal-photos', true)
   on conflict (id) do nothing;
   ```
3. 在 Vercel 設定 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`（service role key 只能放後端）。
4. 照片路徑是隨機 ID，且上傳前已清除 EXIF/GPS。注意：公開 bucket 中「未發布」照片只要知道網址也能讀取，所以發布前仍請在後台移除拍到車牌或人臉的照片。
5. 清理沒人用的照片檔（選用）：`npx tsx scripts/photo-cleanup.ts` 只列出放超過 30 天、已沒有任何文章或車輛使用的檔案，不會刪除。看過清單沒問題，再加 `--delete`。最短 7 天，還在用的、不是本站命名的一律不動，資料庫沒回應就停手。

---

## 3. iPhone 捷徑（Shortcuts）完整設定

目標：在相簿選照片 → 一鍵上傳 → LINE 收到預覽卡片 → 點「✅ 發布到官網」。

先在 Vercel 設定 `JOURNAL_SHORTCUT_TOKEN`（例如 `openssl rand -hex 32` 的結果）並重新部署。

在 iPhone 開啟「捷徑」App → 右上角 **＋** 新增捷徑，命名「好發達日誌」，依序加入動作：

1. **選取照片**（Select Photos）→ 展開，開啟「選取多個」。
2. **調整影像大小**（Resize Image）→ 寬度 `1600`，高度「自動」。
   （Vercel 單次請求上限約 4.5 MB，縮圖可避免上傳失敗。）
3. **轉換影像**（Convert Image）→ 格式 **JPEG**，品質約 `0.8`，**關閉「保留詮釋資料」**。
   （伺服器現在也收 HEIC，但轉成 JPEG 比較小、比較快。關閉詮釋資料是雙重保險，伺服器仍會再清一次 GPS。）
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

要登記車子時，說明用「二手車」或「新車」開頭，例如 `二手車 勁戰 125 2019 45000元`。

選用欄位：`bike_model`（例如 `迪爵`）、`batch_date`（`YYYY-MM-DD`，預設台北今天）。

**成功回應：**
```json
{ "ok": true, "draftId": "jd_...", "photoCount": 3, "status": "preview_ready",
  "title": "JET SL 換機油＋傳動清潔｜天母機車行 好發達車業",
  "previewUrl": "https://<你的網域>/admin/journal?draft=jd_...", "lineNotified": true }
```
`lineNotified: true` 表示已推播預覽卡片到 `LINE_OWNER_USER_IDS`，在 LINE 點「✅ 發布到官網」即可。若 LINE 尚未設定，也可以開 `previewUrl` 在後台發布（這是後台的網址，和上傳用的官網網址不同）。

**也支援 JSON：** `Content-Type: application/json`，本文 `{"note":"...","photos":[{"filename":"a.jpg","mimeType":"image/jpeg","dataBase64":"..."}]}`。

錯誤碼：`401` 權杖錯誤、`503` 伺服器未設定權杖、`415` 本文格式不對、`422` 照片全部被拒（例如不是照片，或超過 10 MB）。

用終端機測試：
```bash
curl -X POST https://<你的網域>/api/journal/shortcut-upload \
  -H "Authorization: Bearer $JOURNAL_SHORTCUT_TOKEN" \
  -F "photos=@IMG_0001.jpg;type=image/jpeg" --form-string "note=迪爵 換機油"
```

---

## 4. 後台 `/admin/journal`

- 每個人用自己的手機刷臉或按指紋登入，登入一次就能用全部後台工具。設定、加手機與手機不見時的做法見 [`security.md`](./security.md)。舊的共用權杖 `JOURNAL_ADMIN_TOKEN` 已停用，程式也不能再用它呼叫 API。
- 正式環境沒有設定好，後台與 API 一律回 `503`，不會開放匿名操作。
- 本機／測試環境要按「以示範模式登入」才能操作。正式版沒有這個按鈕。
- 功能：檢視 LINE／捷徑／後台上傳的草稿、逐張檢查已清除 EXIF 的照片並移除不適合的照片、勾選「已確認無車牌與人臉」（未勾選不能發布）、編輯標題／摘要／內文／IG 文案、**一鍵複製 IG 文案＋Hashtags**、發布、取消、上傳照片、填寫原廠零件與手冊、發到 IG 或重試。

### 後台 `/admin/vehicles`

同一次登入。登記與修改二手車和新車、換封面、移除照片、上架、已售出、下架、重新上架、發到 IG。下方「手機發文」可以產生登入用的 QR code、看有哪些手機登入、停用某一支手機，也會顯示 Instagram 與共用資料夾有沒有連結。

---

## 5. Instagram 自動發文（#P7-4，程式已完成，等店主提供帳號）

官網發布後，用同一批照片發到店裡自己的 Instagram。只發**自己的帳號**時，[Standard Access](https://developers.facebook.com/docs/instagram-platform/overview/) 就夠，**不需要 App 審核，也不需要 Facebook 粉絲專頁**。

### 店主要做的事

1. 在 Instagram App 把帳號改成**專業帳號**（商業或創作者），並設為公開。
2. 到 <https://developers.facebook.com/> 註冊開發者，建立一個 App，加入 **Instagram** 產品。
3. App Dashboard → **Instagram → API setup with Instagram login** → 加入店裡的帳號，權限要有 `instagram_business_basic` 和 `instagram_business_content_publish` → 按 **Generate token**，登入後複製（[官方步驟](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/get-started)）。
4. 在 Vercel 設定 `INSTAGRAM_ACCESS_TOKEN`（貼上權杖）和 `INSTAGRAM_PUBLISH_ENABLED=true`，重新部署。

需要正式的 https 網址和 Supabase 006，因為 Instagram 會自己來網站抓照片。權杖 60 天到期，系統會自動更新並存在資料庫，只有連續 60 天都沒執行排程或帳號改密碼時才要重貼。

### 系統怎麼做

- 每篇只會發一次。發布的那一步如果沒有收到回應，會先查帳號上有沒有出現這篇，查不出來就停下來請人確認，不會冒險重發。
- 暫時性的錯誤會自動再試，次數有限。最後還是失敗會用 LINE 通知，後台顯示原因和「再發一次 IG」。
- 照片會另外做一份符合 IG 規定的版本（JPEG，比例 4:5 到 1.91:1，只差一點就裁邊，差太多就補邊），最多 20 張（[規格](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing/)）。
- 成功後把貼文網址存回來，後台、LINE 和車子頁面可以點過去。
- **IG 的貼文發出後，程式不能改內容。** 車子賣掉時請自己到 IG 編輯或刪除。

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

- 登入方式與 `/admin/journal` 相同。
- **評論回覆**：貼上評論 → 產生草稿 → 核對、修改 → 複製，再自行貼到 Google 商家。系統不會自動送出。
- **管道連結**：選頁面與管道 → 複製，放到 Google 商家檔案、IG 自介、Threads 或 LINE 圖文選單。
- **交車感謝卡片**：`buildDeliveryThanksFlex()` 目前只產生 LINE 訊息內容，尚未接上自動發送。之後接上時，只能發給已加入官方帳號並同意接收的車主。
- 不要用折扣、贈品交換評論，也不要只請滿意的客人留評，兩者都違反 Google 政策。

---

## 7. 共用資料夾（選用，Google 雲端硬碟）

店裡的人把照片放進手機的雲端硬碟資料夾，系統定期檢查，把新照片整理成草稿並用 LINE 送預覽。不會自動公開。

1. 在 Google 雲端硬碟建立一個資料夾，裡面再建三個：`維修日誌`、`二手車`、`新車`。
2. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立專案 → 啟用 **Google Drive API** → 建立[服務帳號](https://developers.google.com/identity/protocols/oauth2/service-account) → 新增 JSON 金鑰。
3. 把第 1 步的資料夾「共用」給服務帳號的信箱，權限選**檢視者**。它只看得到這個資料夾。
4. 在 Vercel 設定 `GOOGLE_DRIVE_FOLDER_ID`（貼整個資料夾網址也可以）、`GOOGLE_SERVICE_ACCOUNT_EMAIL`（JSON 裡的 `client_email`）、`GOOGLE_SERVICE_ACCOUNT_KEY`（`private_key`）。
5. 在發文頁按「檢查有沒有新照片」，或在 LINE 傳「匯入」。

分組方式：二手車與新車的資料夾裡，**一台車開一個子資料夾**，資料夾名稱就是那句話，例如 `勁戰 125 2019 45000元`。直接放在外層的照片，拍攝時間相差一小時以上會分成不同草稿。同一張照片不會匯入兩次。

## 8. 排程

`vercel.json` 每天執行 `/api/cron/sync` 一次：重試 IG、更新權杖、檢查共用資料夾、補做中斷的照片。免費的 Vercel 方案[每天最多一次](https://vercel.com/docs/cron-jobs/usage-and-pricing)。有人用 LINE 或發文頁時也會順便執行，最多每 10 分鐘一次。

想要更即時，可以用 [Supabase 的 pg_cron](https://supabase.com/docs/guides/functions/schedule-functions) 每 10 分鐘呼叫一次。先在 Supabase Vault 存入 `site_url` 和 `cron_secret`，再執行：

```sql
select cron.schedule('hfd-sync', '*/10 * * * *', $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') || '/api/cron/sync',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000
  );
$$);
```

---

## 隱私提醒

- 手機登入只存隨機金鑰的雜湊，不存 LINE 的使用者 ID。登入連結的金鑰在網址 `#` 之後，不會進入伺服器日誌。
- 開啟 Instagram 後，照片和文案會送到 Meta。開啟共用資料夾後，系統會從 Google 讀取那個資料夾的照片。

- 評論回覆助理會先遮蔽車牌、電話、信箱與證號。啟用 `GEMINI_API_KEY` 時，遮蔽後的評論與評論者名稱會送到 Google 產生草稿。
- 官網顯示 Google 評論時，評論者頭像直接由 Google 伺服器載入。

- 啟用 `GEMINI_API_KEY` 代表施工說明（已遮蔽車牌與電話）會送到 Google 產生文案；不需要可留空。
- 日誌只記錄事件類型，不記錄請求內容、userId 或憑證。
- 公開文章前，請確認照片沒有客人車牌、人臉或可辨識的私人物品。
