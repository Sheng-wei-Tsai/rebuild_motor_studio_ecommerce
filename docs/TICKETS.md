# Haofada Motor Studio — Central Ticket Board (main → subagents)

> **Main (Coordinator)** owns this file. Subagents only pick `ready-for-agent` tickets with their owner.  
> Branch: `orca/<slug>` · `t3/<slug>` · Base branch: `master` (`bd071e2`)  
> Rules: One ticket = one owner = one branch = one PR/merge. Never edit outside ticket scope. Never commit secrets, fake prices, or unverified part numbers. Follow `docs/service-privacy.md`.

## How main opens work
1. Pick a `ready-for-agent` ticket below (recommended order: `#P7-1` → `#P7-2` → `#P7-3` → `#P7-4`).
2. Check live quotas via `agent-router status` and spawn one child worktree from `--base-branch master`.
3. Verify diff + full QA (`npm audit`, `npm run typecheck`, `npx eslint src tests --max-warnings=0`, `npm test`, `npm run build`, `npx playwright test`, `python3 -m unittest discover -s scripts -p 'test_hfd_*.py'`) before requesting human approval.

---

### Ticket #P7-1 — 天母高意圖 SEO 落地頁 (`/guide/[slug]`) ＋ `/llms.txt` GEO ＋ Threads／Google 商家一鍵文案
- **Phase**: `Phase 7` (`7.2` + `7.1` multi-channel copy)
- **Status**: `ready-for-agent`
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
  - [ ] `/guide`、6+ 篇 `/guide/[slug]` 與 `/llms.txt` 正常回傳 200，含合法 JSON-LD 與真實台灣料號
  - [ ] `/admin/journal` 可一鍵複製 Google 商家動態與 Threads 筆記文案
  - [ ] `npm run typecheck`, `npx eslint src tests --max-warnings=0`, `npm test`, `npm run build`, `npx playwright test`, `npm audit` (0 vuln) 全綠
  - [ ] 桌機 1440px 與手機 390px 截圖驗收無跑版

---

### Ticket #P7-2 — Native AI「車款原廠規格＋症狀快篩小幫手」(`/check`)
- **Phase**: `Phase 7` (`7.3`)
- **Status**: `ready-for-agent`
- **Owner**: `agent:claude` (or `agent:cursor` fallback via `agent-router`)
- **Branch**: `orca/p7-ai-symptom-check`
- **Why**: 把 1,835 筆純台灣原廠手冊料號轉化為免登入、高分享率的自然獲客互動工具，回答騎士最常問的「這台車用哪顆火星塞／電瓶？起步抖動或 1 萬公里大保養該查什麼？」，並一鍵帶入 `/booking`。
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
  - [ ] 支援勁戰、迪爵、JET SL、GP125、Many、雷霆、SUI、偉士牌等台灣車款查詢與症狀快篩
  - [ ] 一鍵帶入 `/booking` 流程於桌機與手機 E2E 通過
  - [ ] `npm run typecheck`, `npx eslint src tests --max-warnings=0`, `npm test`, `npm run build`, `npx playwright test` 全綠

---

### Ticket #P7-3 — Google 五星口碑飛輪（AI 評論回覆助理＋交車評論引導）＋免個資 UTM 來源看板
- **Phase**: `Phase 7` (`7.4`)
- **Status**: `ready-for-agent`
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
  - [ ] `/admin/marketing` 可輸入評論產生自然中文回覆並一鍵複製，且正式環境未設權杖回 `503`
  - [ ] 預約／LINE 導流按鈕可記錄白名單匿名來源（非白名單一律歸類 `direct`，不記個資）
  - [ ] 全套單元測試、建置與 Playwright E2E 通過

---

### Ticket #P7-4 — Stage C：Instagram Graph API 自動同步發文（待外部權杖就緒）
- **Phase**: `Phase 7` (`Stage C`)
- **Status**: `blocked-on-credentials`（待 IG 專業帳號綁定 FB 粉專並取得 Meta `instagram_content_publish` 長效權杖）
- **Owner**: `agent:claude`
- **Branch**: `orca/p7-ig-autopublish`
- **Why**: 把 Phase 6 已預留的 `journal_drafts.ig_status = 'pending'` 真正接通 Instagram Graph API，完成「老闆傳一次照 → 官網維修日誌＋IG 單圖／輪播自動上架」。
- **Owned files**:
  - `src/lib/instagram/client.ts`（單圖 `/{ig-user-id}/media` 與輪播 `CAROUSEL` 建立＋`/media_publish`，含重試與錯誤寫回 `ig_status='failed'`）
  - `src/app/api/cron/publish-instagram/route.ts`（驗證 `CRON_SECRET`，掃描 `ig_status = 'pending'` 且 `status = 'published'` 且 `plate_checked = true` 的文章並發布）
  - `src/lib/line/webhook.ts`（`publish_all` 改為即時或排程呼叫 IG publisher 並回報貼文連結）
  - `docs/line-journal-setup.md`（補齊 Meta App 與 Vercel Cron 設定步驟）
  - `tests/unit/instagram.test.ts`
- **Done when**:
  - [ ] 未設定 IG 權杖時安全降級不影響官網發布
  - [ ] Mock Graph API 單圖與多圖輪播流程單元測試全過、不重複發文（檢查 `ig_media_id` 冪等）
