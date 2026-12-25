# Launch Decisions

This project has been migrated from the static prototype into a tested Next.js app. The app can run and deploy, but these decisions are still needed before public launch.

## Content

| Decision | Current value | Needed from you |
| --- | --- | --- |
| Founding story | 2002 training at 坤鴻機車行, 2017 founding | Confirm if this is correct. The old prototype also said 1985 / 30 years. |
| LINE Official Account | `@haofada` | Confirm the real LINE ID and provide Messaging API credentials if chatbot automation is needed. |
| Used bike inventory | 9 prototype bikes | Provide real stock, prices, mileage, photos, and sold/available status. |
| Social links | Hidden | Provide Instagram/Facebook URLs if they should appear. |
| Reviews | Google Maps link or attributed Places rating | Configure Places credentials and quota before enabling live ratings. |
| Service prices | Migrated prototype prices | Confirm each listed price and duration. |

## Product And Booking

| Decision | Recommendation |
| --- | --- |
| Booking storage | Start with a simple database table on Vercel Postgres or Supabase. |
| Notifications | Send booking/contact notifications to email first; add LINE push after official credentials are ready. |
| Shop behavior | Keep as inquiry cart until inventory and payment flow are confirmed. |
| Materials inventory | Use Supabase/Postgres before real use. Current admin is a tested seed/in-memory prototype. |
| OEM material data | Verify each part number from catalog/frame number before marking as `verified-oem`. |
| CMS | Use Sanity, Strapi, or Supabase admin for used bikes if the shop will update inventory often. |
| Maps | Current app links to Google Maps by coordinates. Use an embedded map only if you want it visible on-page. |

## Deployment

1. Create a Vercel project from this GitHub repo.
2. Set `NEXT_PUBLIC_SITE_URL` to the production domain.
3. Run Vercel build with `npm run build`.
4. After deployment, run a smoke test on `/`, `/booking`, `/used-bikes`, and `/contact`.

## Phase 8 · #P8-1 上線體檢

1. 店主先核對 Supabase 專案狀態與 migration 紀錄。若 001 已手動建表，先核對結構，勿刪表重建。人工核准後才套用缺少的 migration 至 004。004 將三張材料表開啟 RLS，撤銷公開、匿名與一般會員權限。另確認公開的 `journal-photos` 只允許伺服器寫入，遵守[照片隱私規範](service-privacy.md)。
2. 依 [後台登入與安全](security.md) 設定後台自己的網址並加入手機，在後台網址登入，再開啟 `/admin/launch`。體檢頁和 `GET /api/admin/launch` 共用登入驗證並禁止快取。未登入回 401，正式環境沒有設定好後台網址回 503。體檢只讀取狀態，不復原專案、不執行 SQL、不發訊息。環境變數只顯示是否填寫，選填項目可留空。
3. 「就緒」代表該項探測通過。「未設定」請補設定或核對 ID。「連線失敗」先檢查服務、網路、金鑰與權限。「資料表缺少」請核對 migration 和 PostgREST schema 快取。資料表以零列查詢驗證，無法證明權限設定正確，須另外核對 RLS。
4. 依 [LINE 設定指南](line-journal-setup.md) 確認官方 ID、Webhook 接收網址、啟用狀態與店主白名單。體檢只比對 Bot 資訊與設定，仍須另行驗收簽章及收件。IG 缺項固定參考 [#P7-4](TICKETS.md)，現階段手動發文。
5. Google 評分卡沿用現有快取與 Google 地圖標示，評論邀請採中性用語，結構化資料不含商家自評。體檢只看設定與同一執行個體最近一次前台顯示模式。冷啟動時沒有紀錄，不會主動查詢 Places，設定齊全仍需核對前台。
6. 日誌查詢限制為兩秒，取消自動重試。查詢失敗時列表和單篇以 HTTP 200 顯示暫時無法讀取及預約入口。單篇不加 noindex，只有網址無效或確認找不到已發布文章才走 404。未填資料庫設定仍使用既有記憶體模式。

本機驗收先跑 `npm run qa`、`npx playwright test`，再跑 `npm run test:prod`。正式模式測試使用兩個本機 next start 執行個體，一個連不到資料庫，一個連到臨時的本機資料庫。這個指令會自己重新建置。截圖位於 `test-results/`，不提交至 Git。
