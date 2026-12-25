# Haofada Motor Studio — Central Ticket Board (main → subagents)

> **Main (Coordinator)** owns this file. Subagents only pick `ready-for-agent` tickets with their owner.  
> Branch: `orca/<slug>` · `t3/<slug>` · Base branch: `master` (`029a0fd`)  
> Rules: One ticket = one owner = one branch = one PR/merge. Never edit outside ticket scope. Never commit secrets, fake prices, or unverified part numbers. Follow `docs/service-privacy.md`.

## How main opens work
1. Pick a `ready-for-agent` ticket below (Phase 8 order: `#P8-1` → `#P8-2` ∥ `#P8-3` → `#P8-4` ∥ `#P8-5`；`#P7-4` waits for credentials).
2. Check live quotas via `agent-router status` and spawn one child worktree from `--base-branch master`.
3. Verify diff + full QA (`npm audit`, `npm run typecheck`, `npx eslint src tests --max-warnings=0`（`#P8-1` 合併後改用 `npm run lint`）, `npm test`, `npm run build`, `npx playwright test`, `python3 -m unittest discover -s scripts -p 'test_hfd_*.py'`) before requesting human approval.

---

### Ticket #P7-1 — 天母高意圖 SEO 落地頁 (`/guide/[slug]`) ＋ `/llms.txt` GEO ＋ Threads／Google 商家一鍵文案
- **Phase**: `Phase 7` (`7.2` + `7.1` multi-channel copy)
- **Status**: `completed`
- **Commit**: `beb9aff`（merge 至 `master`，feature commit `beb8db3`，Vercel Production 部署成功）
- **成果**: 8 篇 `/guide/[slug]`、`/llms.txt`、`areaServed`／`hasOfferCatalog`、Google 商家與 Threads 一鍵文案。
- **上線後待辦**: `LINE_OFFICIAL_ACCOUNT_ID` 未確認，指南內的加好友連結由 `#P8-2` 修正。
- **Owner**: `agent:claude` (or `agent:cursor` fallback via `agent-router`)
- **Branch**: `orca/p7-local-seo-geo`
- **Why**: 最快讓 Google 與 AI 搜尋（ChatGPT / Perplexity / Google AI Overview）開始收錄天母在地關鍵字，並讓老闆每次發文一次取得「官網＋IG＋Google 商家動態＋Threads」四種免費曝光文案。
- **Owned files**:
  - `src/lib/guides.ts`（6–8 篇天母／士林高意圖專題定義，對接 `data/hfd-parts.csv` 真實台灣原廠料號與 `listPublishedPosts()` 相關實拍）
  - `src/app/guide/page.tsx`、`src/app/guide/[slug]/page.tsx`（含 `FAQPage` / `Service` JSON-LD、動態 metadata、預約與 LINE CTA）
  - `src/app/llms.txt/route.ts`（乾淨 Markdown 門市摘要與服務目錄，供 AI 搜尋引擎讀取）
  - `src/lib/seo.ts`（強化 `areaServed`：天母、天母東路、石牌、蘭雅、芝山、士林、北投、榮總周邊＋`hasOfferCatalog`＋可選 `sameAs`）
  - `src/app/sitemap.ts`（加入 `/guide` 與所有 `/guide/[slug]`）
  - `src/lib/journal/copywriter.ts`、`src/lib/journal/types.ts`、`src/app/admin/journal/JournalAdmin.tsx`（新增 `gbpPost` Google 商家動態與 `threadsPost` 師傅筆記生成＋一鍵複製按鈕；`/journal/[slug]` 自動內鏈到對應 `/guide/[slug]`）
  - `src/components/NavClient.tsx`（或 `/services` 入口連結，保持手機選單簡潔）
  - `tests/unit/guides-geo.test.ts`、`tests/e2e/guides.spec.ts`
- **Guardrails**:
  - 所有車款料號規格必須直接來自 `data/hfd-parts.csv`，禁止編造價格、料號或海外資料。
  - `gbpPost` / `threadsPost` 維持車牌與電話遮蔽，Gemini 未設定時規則產生器須穩定產出。
- **Done when**:
  - [x] `/guide`、6+ 篇 `/guide/[slug]` 與 `/llms.txt` 正常回傳 200，含合法 JSON-LD 與真實台灣料號
  - [x] `/admin/journal` 可一鍵複製 Google 商家動態與 Threads 筆記文案
  - [x] `npm run typecheck`, `npx eslint src tests --max-warnings=0`, `npm test`, `npm run build`, `npx playwright test`, `npm audit` (0 vuln) 全綠
  - [x] 桌機 1440px 與手機 390px 截圖驗收無跑版

---

### Ticket #P7-2 — Native AI「車款原廠規格＋症狀快篩小幫手」(`/check`)
- **Phase**: `Phase 7` (`7.3`)
- **Status**: `completed`
- **Commit**: `c5a3974`（merge 至 `master`，feature commit `629c041`，Vercel Production 部署成功）
- **成果**: `/check` 車款規格與症狀快篩、`/api/check` 限流與去識別、一鍵帶入 `/booking`。
- **上線後待辦**: 料號實為 1,378 組（五個核准來源），原文 1,835 含 NCY 與 Webike，已更正。預約仍需客人自行致電，見 `#P8-3`。
- **Owner**: `agent:claude` (or `agent:cursor` fallback via `agent-router`)
- **Branch**: `orca/p7-ai-symptom-check`
- **Why**: 把 1,378 組純台灣原廠料號轉化為免登入、高分享率的自然獲客互動工具，回答騎士最常問的「這台車用哪顆火星塞／電瓶？起步抖動或 1 萬公里大保養該查什麼？」，並一鍵帶入 `/booking`。
- **Owned files**:
  - `src/lib/check/catalog-lookup.ts`（純讀取 `data/hfd-parts.csv` 與 `data/hfd-series.csv`，依車款／車系回傳已驗證台灣原廠耗材）
  - `src/lib/check/diagnose.ts`（Grounded 症狀快篩＋保養週期建議；可選 `GEMINI_API_KEY` 潤飾，嚴格禁止編造價格／未收錄料號／過度承諾，無 key 時以規則引擎穩定回傳）
  - `src/app/api/check/route.ts`（rate-limit／輸入長度驗證，不存個資）
  - `src/app/check/page.tsx`、`src/app/check/CheckClient.tsx`（免登入互動 UI，結果附一鍵帶參數跳轉 `/booking?service=...&bike=...&note=...` 與加 LINE 連結）
  - `src/app/booking/page.tsx`、`src/components/BookingForm.tsx`（安全預填 `bike`／症狀摘要，不自動提交、不把敏感個資放進永久記錄）
  - `src/app/sitemap.ts`（收錄 `/check`）
  - `tests/unit/check.test.ts`、`tests/e2e/check.spec.ts`
- **Guardrails**:
  - 絕不輸出任何「保證價格」或未經現場拆檢的絕對診斷；明確標註「實際狀況與報價依現場檢修為準」。
  - 不記錄車牌、電話或個人識別資料。
- **Done when**:
  - [x] 支援勁戰、迪爵、JET SL、GP125、Many、雷霆、SUI、偉士牌等台灣車款查詢與症狀快篩
  - [x] 一鍵帶入 `/booking` 流程於桌機與手機 E2E 通過
  - [x] `npm run typecheck`, `npx eslint src tests --max-warnings=0`, `npm test`, `npm run build`, `npx playwright test` 全綠

---

### Ticket #P7-3 — Google 五星口碑飛輪（AI 評論回覆助理＋交車評論引導）＋免個資 UTM 來源看板
- **Phase**: `Phase 7` (`7.4`)
- **Status**: `completed`
- **Commit**: `029a0fd`（merge 至 `master`，feature commit `466c9a7`，Vercel Production 部署成功）
- **成果**: Google Places 即時評價、`/admin/marketing` 評論回覆助理、UTM 連結與匿名計數、交車感謝卡片 helper。
- **上線後待辦**: 正式站目前顯示無評分的降級畫面，後台回 503。migration 003 的 CI 失敗（Supabase 專案暫停）。需店主完成 H1、H3、H4。交車卡片尚未接自動發送。
- **Owner**: `agent:claude` (or `agent:cursor` fallback via `agent-router`)
- **Branch**: `orca/p7-review-utm-flywheel`
- **Why**: Google 地圖評論數＋店家回覆活躍度是台北在地免費曝光最高槓桿；搭配免個資 UTM 來源追蹤，讓老闆知道 Google 地圖／搜尋／IG／Threads／LINE 哪個免費管道最有效。
- **Owned files**:
  - `src/lib/marketing/review-reply.ts`（AI／規則產生自然有溫度、含天母在地關鍵字的 Google 評論回覆草稿，支援正評與中性／負評妥善應對）
  - `src/lib/marketing/utm.ts`（白名單來源 `google_search | google_maps | ig | threads | line | direct` 聚合計數，遵循 `docs/service-privacy.md` 分析邊界：不存自由文字、完整網址、IP 或個資）
  - `src/app/api/admin/review-reply/route.ts`（同 `/api/admin/journal` 權杖保護）
  - `src/app/api/marketing/event/route.ts`（匿名白名單來源事件記錄，供預約與 LINE 點擊彙總）
  - `src/app/admin/marketing/page.tsx`（AI Google 評論回覆助理＋產生專屬 UTM 連結小工具＋各管道預約點擊彙總）
  - `src/lib/line/client.ts`（交車感謝訊息卡片 helper，附 `GOOGLE_REVIEW_URL` 可選按鈕，嚴格僅在車主已同意互動時使用、無利誘文字）
  - `.env.example`（新增 `GOOGLE_REVIEW_URL` 空白佔位）
  - `tests/unit/marketing.test.ts`、`tests/e2e/marketing.spec.ts`
- **Guardrails**:
  - 禁止假評論生成、禁止任何「留五星送贈品」違規字眼。
  - 分析事件僅存日期、白名單管道與事件類型，嚴守 `docs/service-privacy.md`。
- **Done when**:
  - [x] `/admin/marketing` 可輸入評論產生自然中文回覆並一鍵複製，且正式環境未設權杖回 `503`
  - [x] 預約／LINE 導流按鈕可記錄白名單匿名來源（非白名單一律歸類 `direct`，不記個資）
  - [x] 全套單元測試、建置與 Playwright E2E 通過

---

### Ticket #P7-4 — Stage C：Instagram 自動同步發文（程式完成，待店主帳號）
- **Phase**: `Phase 7` (`Stage C`)
- **Status**: `code-complete`，以模擬伺服器測試，尚未連過真正的 Instagram
- **仍缺（店主提供）**:
  - [ ] Instagram 專業帳號（商業或創作者）
  - [ ] Meta 開發者 App 產生的長效權杖，含 `instagram_business_basic`、`instagram_business_content_publish`（只放 Vercel Production）
  - [ ] `CRON_SECRET`（只放 Vercel Production）
  - [ ] Supabase 恢復，migration 002、006 與公開 `journal-photos` bucket 就緒，正式 https 網址
- **更正**: 只發自己的帳號用 Standard Access 即可，**不需要** App 審核，也**不需要** Facebook 粉絲專頁。原本列的 `instagram_content_publish` 是舊的 Facebook 登入權限名稱
- **現況**: `src/lib/instagram/` 已接上日誌、二手車與新車。設定步驟見 `docs/line-journal-setup.md` 第 5 節
- **Owner**: `agent:claude`
- **Branch**: `orca/p7-ig-autopublish`
- **Why**: 把 Phase 6 已預留的 `journal_drafts.ig_status = 'pending'` 真正接通 Instagram Graph API，完成「老闆傳一次照 → 官網維修日誌＋IG 單圖／輪播自動上架」。
- **Owned files**:
  - `src/lib/instagram/client.ts`（單圖 `/{ig-user-id}/media` 與輪播 `CAROUSEL` 建立＋`/media_publish`，含重試與錯誤寫回 `ig_status='failed'`）
  - `src/app/api/cron/sync/route.ts`（驗證 `CRON_SECRET`，掃描 `ig_status = 'pending'` 且 `status = 'published'` 且 `plate_checked = true` 的文章並發布）
  - `src/lib/line/webhook.ts`（`publish_all` 改為即時或排程呼叫 IG publisher 並回報貼文連結）
  - `docs/line-journal-setup.md`（補齊 Meta App 與 Vercel Cron 設定步驟）
  - `tests/unit/instagram.test.ts`
- **Done when**:
  - [x] 未設定 IG 權杖時安全降級不影響官網發布
  - [x] Mock Graph API 單圖與多圖輪播流程單元測試全過、不重複發文（檢查 `ig_media_id` 冪等）

---

# Phase 8 — 真的能接客（藍圖見 `PLAN.md` Phase 8）

| 工單 | 名稱 | 狀態 | 開發需憑證 | 正式啟用需要 | 先決工單 |
|---|---|---|---|---|---|
| `#P8-1` | 上線止血與體檢頁 | `ready-for-agent` | 否 | H3 才能登入正式後台 | 無 |
| `#P8-2` | 公開站只留真的 | `blocked-by #P8-1` | 否 | H2、H6 補真資料，缺少時安全降級 | `#P8-1` |
| `#P8-3` | 真實預約閉環 | `blocked-by #P8-1` | 否 | H1、H2、H3、H6、H7 | `#P8-1` |
| `#P8-4` | 免個資保養行事曆 | `code-complete` | 否 | 無 | `#P8-2` |
| `#P8-5` | 純原廠目錄與現場估價單 | `code-complete` | 否 | H3 | `#P8-2` |
| `#P8-6` | 手機刷臉或指紋登入後台 | `code-complete` | 否 | 後台網址、migration 008、Vercel 設定、兩支手機 | `#P8-2` |
| `#P8-7` | 零件快速搜尋 | `code-complete` | 否 | `#P8-6` 的登入 | `#P8-5`、`#P8-6` |
| `#P8-8` | 預約名額、客人紀錄與照片空間 | `code-complete` | 否 | H1、H3、H7、migration 010、店主同意告知內容 | `#P8-3`、`#P8-6` |

H1–H7 為店主待辦，定義在 `PLAN.md` 8.2。

### 所有 Phase 8 工單的共同規則
- 動工前先讀 `node_modules/next/dist/docs/` 的相關章節（見 `AGENTS.md`）。
- 零件只用 `台灣山葉`、`三陽原廠`、`光陽原廠`、`光陽手冊`、`台鈴原廠`。不捏造價格、好評或數據。
- 只修改自己列出的檔案。需要動到別張工單的檔案時，停下來回報 main。
- 文件、測試與範例不放真實個資，也不放像密碼或金鑰的字串。測試用值在執行時產生。
- **共同驗收**：`npm run qa`（typecheck、lint、Vitest、build）、`npx playwright test`、正式模式測試、`npm audit` 0 漏洞，桌機 1440 與手機 390 無橫向溢出。

### 整合點（只由 main 在合併後補一行）

| 檔案 | 擁有者 | 合併後補上 |
|---|---|---|
| `src/app/admin/page.tsx` | `#P8-2` | `/admin/launch`、`/admin/bookings`、`/admin/quote` 連結 |
| `src/app/sitemap.ts` | `#P8-2` | `/care` |
| `src/lib/launch/checks.ts` | `#P8-1` | `bookings` 資料表檢查 |

---

### Ticket #P8-1 — 上線止血：修復 `/journal`、`/admin/launch` 體檢頁、QA 全綠
- **Phase**: `Phase 8` · **Status**: `ready-for-agent` · **外部憑證**: 不需要
- **Owner**: `agent:claude` · **Branch**: `orca/p8-launch-readiness`
- **Why**: 正式站 `/journal` 現在回 500，這是客人與 Google 都看得到的故障。老闆也沒有地方知道哪個設定沒完成。先止血並補上正式模式測試，後面的工單才驗得準。
- **做什麼**:
  1. 資料庫讀取失敗時，`/journal` 顯示「日誌暫時無法讀取」與預約入口。單篇頁不得誤回 404，以免 Google 移除既有文章；依 Next 文件選擇可行的暫時性錯誤處理。縮短等待時間。
  2. `/admin/launch` 逐項顯示「就緒／未設定／連線失敗／資料表缺少」，附下一步與文件連結：
     - 環境變數只回報是否設定，不顯示值、長度或片段
     - Supabase 連線、001–003 資料表、storage bucket
     - LINE bot 資訊與 webhook 設定（唯讀，不發訊息），並比對公開的 LINE ID
     - Google Places 模式，沿用既有快取，不增加付費查詢
     - IG 固定列出 `#P7-4` 尚缺項目
  3. migration `004` 為 001 的三張表啟用 RLS，並撤銷 anon／authenticated 權限。
  4. 移除 `aggregateRating` JSON-LD。頁面上註明來源的 Google 評分照常顯示。「留個好評」改為中性的「留下評論」。
  5. 刪除未被引用的一次性海外抓圖腳本與對應 npm scripts，其餘修正 lint。刪除前逐檔確認引用。
  6. 穩定 E2E：每個工位測試自建已知狀態，以條件等待取代固定倒數值。截圖改寫入 `test-results/`。把 `site.spec.ts` 拆成 `home`、`booking`、`used-bikes`、`demo` 四支。
- **Owned files**:
  - `src/app/journal/page.tsx`、`src/app/journal/[slug]/page.tsx`、`src/lib/journal/store.ts`
  - `src/lib/launch/checks.ts`、`src/app/api/admin/launch/route.ts`、`src/app/admin/launch/*`（新增）
  - `supabase/migrations/004_lock_material_tables.sql`（新增）
  - `src/lib/seo.ts`、`src/components/GoogleReviewsSection.tsx`
  - `scripts/*.ts`、`package.json`、`playwright.config.ts`、`playwright.prod.config.ts`（新增，以 `next start` 測正式模式）
  - `docs/launch-decisions.md`
  - `tests/e2e/`：`site.spec.ts`（拆分）、`smartcare.spec.ts`、`journal.spec.ts`、`marketing.spec.ts`，其他 spec 只改截圖路徑
  - `tests/prod/launch.spec.ts`、`tests/unit/launch.test.ts`（新增）、`tests/unit/marketing.test.ts`、`tests/unit/seo.test.ts`
- **Guardrails**: 沿用 `checkAdmin`，正式環境未設權杖回 503。不自動恢復 Supabase、不執行遠端 migration、不發 LINE 訊息。
- **Done when**:
  - [ ] Vitest：以注入的假 transport 覆蓋每個檢查的四種狀態，回應不含任何環境變數值
  - [ ] 正式模式 Playwright：Supabase 指向無法連線的位址時，`/journal` 不是 500，且數秒內回應
  - [ ] 正式模式 Playwright：未登入讀不到體檢結果，未設權杖回 503
  - [ ] 所有頁面的 JSON-LD 都沒有 `aggregateRating`
  - [ ] `npm run qa` 全綠，lint 0 error、0 warning
  - [ ] `site` 拆分後各支與 `smartcare` 以 `--repeat-each=10` 全過，執行後 `git status` 無截圖異動

---

### Ticket #P8-2 — 公開站只留真的：下架模擬資料、校正 LINE 入口、老偉士實績詢價
- **Phase**: `Phase 8` · **Status**: `blocked-by #P8-1` · **外部憑證**: 開發不需要（H2、H6 之後補真資料）
- **Owner**: `agent:claude` · **Branch**: `orca/p8-public-truth`
- **Why**: 客人若照假的候時跑一趟，或詢問不存在的二手車，信任就沒了。同樣的版位改放真實老偉士施工案例，才會帶來高單價詢問。
- **做什麼**:
  1. 模擬功能（`/workshop`、`/garage`、`/orders`、`/tech`、`/line`、示範用 `/admin/*`、`/api/demo/*`）在正式環境回 404，本機開發與 E2E 照常可用。
  2. 導覽列、頁尾、sitemap、LINE 小工具、LINE 歡迎詞的快速回覆，全部不再連向模擬頁。
  3. LINE 圖文選單六格改為：預約進廠、車況快篩、維修日誌、保養指南、服務項目、聯絡門市。圖片、JSON、部署腳本同步更新。
  4. 移除 9 台 prototype 二手車。沒有真實庫存時顯示「目前庫存請洽門市」、真實案例與詢價入口。舊車輛網址回 404 或導回列表。
  5. `/shop` 與服務項目的未確認售價改為「現場報價」。`/new` 的牌價沒有可核對的台灣官方來源就不顯示。
  6. 刪除未使用的 `TrustWall` 與 `testimonials`（來源不明的客戶證言）。
  7. 未設定 `LINE_OFFICIAL_ACCOUNT_ID` 時不顯示加好友按鈕，改用電話，移除 `@haofada` 預設值。
- **Owned files**:
  - `src/lib/demo-gate.ts`（新增）、`src/lib/data.ts`、`src/types/content.ts`、`src/lib/line/client.ts`
  - 上述模擬頁面與 `src/app/api/demo/*`、`src/app/admin/page.tsx`、`src/app/admin/{orders,materials,insights}/`
  - `src/app/{used-bikes,shop,new,services}/`、`src/app/page.tsx`、`src/app/check/CheckClient.tsx`、`src/app/guide/[slug]/page.tsx`
  - `src/app/sitemap.ts`、`src/app/robots.ts`、`src/app/llms.txt/route.ts`
  - `src/components/`：`NavClient`、`Footer`、`LineWidget`、`BikeCard`、`ProductGrid`、`NewBikeCard`、`journal/JournalCta`、`home/TrustWall`、`home/CatalogStrip`、`home/HeroParallax`
  - `public/line/*`、`scripts/deploy-line-rich-menu.mjs`、`scripts/export-rich-menu.mjs`、`docs/line-journal-setup.md`
  - `tests/e2e/`：`home`、`used-bikes`、`demo`、`orders`、`care`、`check`、`guides`；`tests/prod/public-truth.spec.ts`、`tests/unit/content.test.ts`、`tests/unit/demo-gate.test.ts`
- **Guardrails**: 不刪除模擬流程的核心程式，它是日後正式工單的規格。案例只用既有真實照片與說明，不補寫價格、車主或成效。`webhook.ts` 屬於 `#P8-3`。
- **Done when**:
  - [ ] 正式模式 Playwright：模擬頁與 `/api/demo/*` 皆 404，逐一走訪 sitemap 與主要頁面的站內連結均無 404
  - [ ] 公開頁不含 `prototype`、模擬候時、未確認售價或未確認 LINE ID
  - [ ] Vitest：`demo-gate` 在正式環境預設關閉，設定錯誤時也關閉
  - [ ] 二手車空庫存、單筆真實庫存兩種狀態都有測試
  - [ ] 圖文選單部署腳本 `--dry-run` 通過，六格不重疊且連結皆存在

---

### Ticket #P8-3 — 真實預約閉環：線上送出 → LINE 接單 → 客人免登入查詢與改期
- **Phase**: `Phase 8` · **Status**: `blocked-by #P8-1` · **外部憑證**: 開發不需要，正式收件需 H1、H2、H3、H6、H7
- **Owner**: `agent:claude` · **Branch**: `orca/p8-booking-loop`
- **Why**: Phase 7 帶來的流量最後都停在「請自己打電話」。打烊後、師傅手上有油時的客人會流失。這張是流量變成進廠的關鍵。
- **做什麼**:
  1. 客人填稱呼、電話、車款、服務、時段，同意蒐集告知後送出。**寫入成功才顯示「已收到，待門市確認」**，不說「預約成功」。
  2. 店主 LINE 收到通知，可按「確認」或「需改期」。`/admin/bookings` 有相同操作，LINE 失敗也不漏單，並標示未通知的項目。
  3. 客人取得一條私密連結，可查狀態、改期、取消，不需登入。
  4. 收件由 `BOOKING_ONLINE_ENABLED` 控制，預設關閉。關閉、無資料庫或寫入失敗時，退回現有電話預約，不假裝收到。
  5. LINE 歡迎詞與自動回覆移除「查工位候時」字樣（`webhook.ts` 由本工單擁有）。
- **Owned files**:
  - `supabase/migrations/005_bookings.sql`（新增：RLS 預設拒絕、只限 service_role、容量檢查與建立在同一交易內）
  - `src/lib/booking.ts`、`src/lib/booking/*`（新增：store、token、notify、retention）
  - `src/app/api/booking/*`、`src/app/api/admin/bookings/route.ts`、`src/app/api/cron/booking-retention/route.ts`、`vercel.json`
  - `src/app/booking/*`、`src/components/BookingForm.tsx`、`src/app/admin/bookings/*`
  - `src/lib/line/webhook.ts`、`src/lib/line/booking-messages.ts`（新增）
  - `src/app/api/contact/route.ts`（同樣假成功且沒有頁面使用，移除）
  - `docs/service-privacy.md`、`.env.example`
  - `tests/unit/booking*.test.ts`、`tests/unit/line-journal.test.ts`、`tests/e2e/booking.spec.ts`、`tests/prod/booking.spec.ts`
- **Guardrails**:
  - 連結權杖用密碼學亂數產生，資料庫只存雜湊。權杖放在網址 `#` 之後，不進伺服器日誌與 referrer。頁面 `noindex`，且不顯示姓名與電話。
  - LINE 通知不含姓名、電話與車牌，聯絡資料只在登入後的後台顯示。日誌不記表單內容。
  - 只有 `LINE_OWNER_USER_IDS` 能操作 postback。重複按鈕、重送表單都不會產生第二筆或第二次異動。
  - 不收車牌。結案後依店主決定的天數清除聯絡資料，未決定前不得開啟正式收件。
  - 每時段台數由店主設定，不自行假設產能。已過時段、公休日與打烊時刻不可選，週六不開放 17:00。
- **Done when**:
  - [ ] Vitest：同時搶最後一個時段只成功一筆；重送不重複；過去日期、週日、週六 17:00 被拒；權杖錯誤、過期、已取消均不洩漏資料
  - [ ] Vitest：LINE 失敗時預約仍保留且後台顯示未通知；非店主 postback 無效
  - [ ] Playwright 桌機與手機：送出 → 店主確認 → 客人看到已確認 → 改期 → 店主重新確認 → 取消
  - [ ] 正式模式 Playwright：未開啟或無資料庫時只提供電話預約，API 不回成功
  - [ ] migration 在本機或隔離的 Supabase 驗證：anon 與 authenticated 無法讀寫，容量限制在併發下有效
  - [ ] 測試日期相對於執行日產生，不再寫死 `2027-01-20`

---

### Ticket #P8-4 — 天母保養行事曆 `/care`：免個資的回訪飛輪
- **Phase**: `Phase 8` · **Status**: `code-complete`，只差實機確認 · **外部憑證**: 不需要
- **Owner**: `agent:claude` · **Branch**: `orca/p8-care-calendar`
- **Why**: 沒有名單也能帶回訪。車主把提醒存進自己的手機行事曆，時間到了由手機提醒，點連結就回到預約。門市不必保管任何資料，也沒有推播費用。
- **做什麼**:
  1. 免登入選項目（下次保養、排氣定檢、雨季前煞車與輪胎檢查、長假前檢查），再選日期或輸入目前里程與每週里程估算日期。
  2. 下載 `.ics`（含提醒），或開啟 Google 日曆。事件連結帶服務項目與 `line`／`direct` 等既有白名單來源，不新增追蹤代碼。
  3. 提供 `/care?item=` 連結與 QR，店主可印在交車單或貼在 Google 商家動態。
- **Owned files**:
  - `src/lib/care-calendar.ts`、`src/app/care/*`、`src/app/api/care/calendar/route.ts`（全部新增）
  - `src/app/guide/page.tsx`（入口）
  - `tests/unit/care-calendar.test.ts`、`tests/e2e/care-calendar.spec.ts`
- **現況**: 里程只在瀏覽器裡計算，由車主自己填下次保養里程，網站不給週期數字。QR 在 `/admin/marketing` 的連結工具產生。
- **Guardrails**:
  - 不存里程、日期或車款，不寫入資料庫。行事曆檔不含車牌與個資。
  - 保養週期須附台灣原廠手冊來源。沒有來源就請車主照手冊自填，不預設數字。里程推算標示為估算。
  - 排氣定檢規則以環境部現行公告為準並附連結，開發時重新查證。
  - 不說「不保養會壞」這類恐嚇文案。LINE 主動推播不在此範圍。
- **Done when**:
  - [x] Vitest：`.ics` 符合 RFC 5545（換行、跳脫、長行折行、`Asia/Taipei`、穩定 UID），跨年與閏日正確，極端里程被拒
  - [x] Playwright 桌機與手機：下載內容正確，連結帶入正確服務，全程沒有送出里程
  - [ ] 實機確認 iPhone、Android 與 LINE 內建瀏覽器可加入行事曆，不支援時顯示手動步驟

---

### Ticket #P8-5 — 純台灣原廠目錄＋現場手機估價單 `/admin/quote`
- **Phase**: `Phase 8` · **Status**: `code-complete`，未在實體手機與 LINE 內建瀏覽器試過 · **外部憑證**: 開發不需要，正式使用需 H3
- **Owner**: `agent:claude` · **Branch**: `orca/p8-oem-quote`
- **Why**: 目錄仍有 2,153 列 NCY／Webike，違反只用台灣原廠來源的規則。清乾淨後，師傅可在車旁用手機查料號、填自己的價格，把清楚的估價傳給客人，減少來回與漏項。
- **做什麼**:
  1. 從 `data/hfd-parts.csv` 移除 NCY 與 Webike，並讓匯入驗證拒絕白名單外的來源。車系對照與缺口表同步修正，不以推測補齊。
  2. `/admin/quote`：查車款 → 勾選原廠料號 → 店主填數量、單價、工資 → 產生可複製到 LINE 的估價文字。
  3. 估價文字註明有效日、「追加項目先經同意」與料號來源。未填價格顯示「待確認」，不計入合計，並標示合計不完整。
- **Owned files**:
  - `data/hfd-parts.csv`、`data/hfd-series.csv`、`data/hfd-parts-gaps.csv`
  - `scripts/hfd*.py`、`scripts/hfd-import/`、`scripts/test_hfd_*.py`
  - `docs/hfd-stock.md`、`docs/materials-data-sources.md`、`docs/parts-database-plan.md`
  - `src/lib/quote.ts`、`src/app/admin/quote/*`、`src/app/api/admin/quote/route.ts`（新增）、`src/app/admin/stock/*`
  - `tests/unit/quote.test.ts`、`tests/unit/check.test.ts`、`tests/unit/guides-geo.test.ts`、`tests/e2e/quote.spec.ts`、`tests/e2e/local-stock.spec.ts`
- **現況**: 目錄 4,588 列、1,378 組品牌加料號，移除 2,153 列。舊料號可查帳、盤點、退料與出清，拒絕進貨，已用舊版程式建立的測試帳本副本驗證，沒有動過店主的帳本。估價有效日沒有預設，每次由店主選。
- **待店主決定**: 預設有效天數、估價是否寫明含稅。`src/lib/materials-data.ts` 的示範庫存仍含 Webike 與 KOSO 連結，正式環境不開放，未在此範圍修改。
- **Guardrails**:
  - 店主電腦的既有帳本可能有 NCY／Webike 庫存。舊料號保留查帳、盤點與出清，但不能新增進貨，也不改寫歷史。先用帳本副本驗證。
  - 系統不建議售價，不存客人姓名、電話或車牌。估價只留在頁面，關閉即清除。
  - 不接雲端庫存，也不自動扣料。正式雲端帳本另開工單。
- **Done when**:
  - [x] CSV 來源只剩五個核准標籤，網域全在官方白名單，既有 4,588 列官方資料內容不變
  - [x] Python 測試：匯入白名單外來源會失敗；含舊料號的帳本仍可讀取與核帳
  - [x] Vitest：金額為整數元、缺價不算 0 元、數量與長度有上限
  - [x] Playwright 手機 390：查料 → 填價 → 複製，內容正確；未登入 401，正式環境未設權杖 503

---

### Ticket #P8-6 — 後台改用手機刷臉或指紋登入，並補強安全
- **Phase**: `Phase 8`
- **Status**: `code-complete`，尚未在正式環境設定，也還沒有用真的手機測試
- **成果**: 每個人用自己的手機登入（通行密鑰），共用權杖停用。`/admin/access` 管理人、手機、登入與備用代碼，`/admin/join` 加入手機。全站安全標頭，後台與發文頁使用嚴格規則。任何正式版都沒有示範登入。每個 API 都有測試確認有人看守。`/admin` 與 `/post` 只在後台自己的網址開放，公開網站的網頁碰不到。邀請、加手機、備用代碼、停用與移除，每次都要重新刷臉或按指紋。
- **仍缺（店主提供）**:
  - [ ] 決定後台自己的網址（與公開網站分開；後台網址換了，手機要重新加入，公開網站換網域則不用）
  - [ ] Supabase、Vercel、GitHub、LINE、Apple／Google 帳號開啟兩步驟驗證
  - [ ] 同意套用 migration 008
  - [ ] 部署前在 Vercel Production 設定 `ADMIN_RP_ID`、`ADMIN_ORIGIN`、`NEXT_PUBLIC_SITE_URL`，上線確認後刪除舊的 `JOURNAL_ADMIN_TOKEN`
  - [ ] 執行 `npm run admin:setup`，加入兩支手機，印出備用代碼
- **Owner**: `agent:claude`
- **Branch**: `Sheng-wei-Tsai/p8-signin`
- **Why**: 後台會有客人的姓名與電話。一組共用密碼被看到一次，就擋不住任何人，也查不出是誰。
- **Owned files**: `src/lib/admin/*`、`src/lib/journal/admin-*.ts`、`src/components/admin/*`、`src/app/admin/{access,join}`、`src/app/api/admin/{access,enrol,session}`、`src/proxy.ts`、`src/lib/csp.mjs`、`supabase/migrations/008_admin_signin.sql`、`scripts/admin-setup-code.ts`、`docs/security.md`
- **Guardrails**:
  - 設定不完整時後台一律關閉（503），不退回示範登入
  - 匯出、刪除、大量讀取客人資料要用 `forAdmin(..., { fresh: true, log })`
  - 新的 API 要列入 `tests/unit/route-guards.test.ts`
- **檢查**: 兩次獨立檢查，第二次攻擊測試後再驗修正，舊問題 9 項全部關閉
- **說明文件**: `docs/security.md`

---

### Ticket #P8-7 — 零件快速搜尋 `/admin/quote`、`/admin/stock`
- **Phase**: `Phase 8` · **Status**: `code-complete`，未在實體手機、條碼槍與真實輸入法上試過 · **外部憑證**: 開發不需要，正式使用需 #P8-6 的後台登入
- **Owner**: `agent:claude` · **Branch**: `Sheng-wei-Tsai/p8-parts-search`
- **Why**: 師傅在車旁找料，每打一個字都要馬上看到結果。店裡的叫法和原廠目錄印的字不同，常用的料也不該每次重打。
- **做什麼**:
  1. 整份原廠目錄在瀏覽器裡搜尋，車款、品名、料號可以混著打。結果一定寫出原廠列了哪些車款。
  2. 店內叫法對照表，未經店主確認的有標記，頁面會說明也找了哪些字。
  3. 常用字、常用零件與釘選，只記在這台裝置，可一鍵清除。
  4. 條碼槍、鍵盤、注音與倉頡、螢幕報讀都能用。
- **Owned files**:
  - `src/lib/parts-search/*`、`src/lib/quote.ts`、`src/app/admin/quote/*`、`src/app/admin/stock/*`、`src/app/admin/parts-search.css`、`src/app/api/admin/quote/route.ts`
  - `data/hfd-parts-index.json`、`scripts/build-parts-index.ts`、`scripts/parts-bench/*`
  - `tests/unit/parts-search.test.ts`、`tests/unit/quote.test.ts`、`tests/e2e/parts-search.spec.ts`、`tests/e2e/quote.spec.ts`、`tests/prod/quote.spec.ts`
- **現況**: 索引檔 102 KB，壓縮後約 21 KB。目錄 CSV 更新後要執行 `npm run parts:index`，忘記時測試會失敗。
- **待店主決定**: 13 組店內叫法是否正確；`/admin/stock` 的公開目錄要不要改成登入才能看。
- **Guardrails**:
  - 每筆結果都要真的符合。別的車款才有的料號只能說明，不能加進估價。
  - 叫法對照只管用字，不代表適用車款。
  - 不存、不建議價格。常用紀錄不送出，不記像電話或車牌的字。
  - 登出、登入過期或手機被停用後，瀏覽器裡的估價目錄要刪掉。
- **Done when**:
  - [x] 3,800 次隨機搜尋與逐列比對的結果完全相同
  - [x] 索引檔與 CSV 不一致時測試失敗
  - [x] Playwright 390 與 1440：混打、條碼、鍵盤、輸入法、常用、登出後清除
  - [x] 正式版在後台的內容安全政策下可搜尋，沒有被擋下的項目
  - [x] 390 px、CPU 慢 4 倍：每次按鍵到結果更新，p95 低於 16 毫秒（三輪實測 9–15 毫秒）
  - [ ] 估價頁打開後的第一個按鍵仍要 19–24 毫秒；第一次開頁比舊版慢約 1 秒（含新的登入）
  - [ ] 實體手機、條碼槍與真實輸入法測試
  - [ ] 店主確認 13 組叫法

---

### Ticket #P8-8 — 預約名額、客人紀錄與照片空間
- **Phase**: `Phase 8` · **Status**: `code-complete` · **外部憑證**: 開發不需要，正式收件需 H1、H3、H7 與店主同意告知內容
- **Owner**: `agent:claude` · **Branch**: `Sheng-wei-Tsai/p8-booking-photos`
- **Why**: 店主決定每個時段收 2 台，客人資料保留到客人要求刪除，後台要找得到，而且不能出現在公開網站。照片也要省空間。
- **做什麼**:
  1. 每時段 2 台，只寫在一處。已滿的時段在填表前就看得到。
  2. 移除自動清除。後台可用稱呼、電話、車款或編號找客人，看每次預約，並依要求給副本或刪除。
  3. 客人可把預約單存成圖片。連結與圖片都不含稱呼、電話與備註。
  4. 告知內容改版（`2026-12-booking-v2`）。店主同意該版本前，線上收件維持關閉。
  5. 店主可更正客人的稱呼與電話（該客人的每次預約一起改），或單筆的車款與備註，都要重新確認是本人。
  6. 照片改存 WebP，相同照片只存一份，並有工具找出沒用到的檔案。
- **Owned files**: `src/lib/booking.ts`、`src/lib/booking/*`、`src/app/booking/*`、`src/app/admin/bookings/*`、`src/app/api/booking/*`、`src/app/api/admin/bookings/*`、`src/components/BookingForm.tsx`、`src/components/BookingTicket.tsx`、`src/lib/journal/photo*.ts`、`src/lib/journal/blobs.ts`、`src/app/photo/*`、`scripts/photo-cleanup.ts`、`supabase/migrations/010_booking_records.sql`、`docs/service-privacy.md`
- **Guardrails**: 不自動刪除客人資料。不把稱呼、電話、車款、備註或車牌放進公開頁面、網址、日誌、快取或 LINE。副本與刪除要重新確認是本人。
- **Done when**:
  - [x] 第二個名額同時被搶時只成功一筆，新預約與改期混合也一樣（Postgres）
  - [x] anon 與 authenticated 不能讀、寫或呼叫任何預約函式
  - [x] 正式版的公開頁面、API、標頭、快取與日誌都找不到做了記號的假客人
  - [x] 副本、刪除與列出超過 5 位客人須重新確認通行金鑰，並留下操作紀錄
  - [ ] 店主同意告知內容，並請顧問看過
  - [ ] 套用 010，確認資料庫有備份，Supabase 與 Vercel 已開兩步驟驗證
