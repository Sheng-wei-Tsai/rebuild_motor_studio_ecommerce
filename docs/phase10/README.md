# Phase 10｜英文搜尋與到店入口

2026-12-26。本版提供可部署的官網功能和外部平台素材。尚未修改 WordPress、DNS、Google 商家檔案或任何人的 Search Console 設定。

## 入口檢查

公開搜尋抽查「scooter repair English Tianmu Taipei Haofada Motor Studio」時，結果有 [舊首頁](https://haofada2017.com/) 和 [舊聯絡頁](https://haofada2017.com/contact-us/)。檢查當時舊站首頁 HTML，沒有找到通往新版 Vercel 的連結。這不能推斷其他使用者的排名。新版現有 [英文首頁](https://motor-studio-ecommerce.vercel.app/en) 已能開啟。中文首頁沒有公開的 Google 驗證標記，無法由此判斷帳號是否已經用其他方法驗證。

| 檔案 | 用途 |
|---|---|
| [wordpress-english.html](wordpress-english.html) | 既有 WordPress 的「自訂 HTML」區塊。貼到首頁導覽下方，預覽後再發布。四個純連結能前往英文首頁、報修、營業資訊與買賣頁。 |
| [google-profile.txt](google-profile.txt) | 英文商家介紹草稿。保留原本商家名稱和既有中文資訊，先確認服務範圍和店家權限。 |
| [english-counter-card.pdf](english-counter-card.pdf) | 一頁 A6 店內小卡。按原尺寸列印並留白邊。QR 碼直接開啟正式英文首頁，不會自動預約或傳送資料。 |

以上三個檔案使用現行官網網域。更換主網域後須重新產生連結和印刷品。後台「評論與免費流量」依 NEXT_PUBLIC_SITE_URL 產生公開入口。請勿將本機預覽產生的 localhost 連結公開。

## 發布與搜尋驗證順序

1. 先確認官網正式主網域。若保留舊站，優先加裝上述入口。不改 DNS 或將不同舊頁全數轉到同一首頁。
2. 登入有權管理的 [Search Console](https://search.google.com/search-console)。核對現有資源，網址前置字元須含 https 和正確主機。若需 HTML 標記，將 Google 提供的 content 值設為公開站環境變數 GOOGLE_SITE_VERIFICATION，重新部署後查看首頁 HTML，再回 Google 完成驗證。已驗證者保留原驗證方法。網域資源用 DNS 驗證。詳見 [Google 所有權驗證說明](https://support.google.com/webmasters/answer/9008080?hl=en)。
3. 提交 [sitemap.xml](https://motor-studio-ecommerce.vercel.app/sitemap.xml)。抽查 /en、/en/contact、/en/guide/tianmu-exhaust-inspection、/en/guide/tianmu-scooter-wont-start 和 /en/guide/vespa-classic-repair-taipei，確認 Google 選定的標準網址與頁面語言相符。
4. 核對 [Google 商家檔案](https://support.google.com/business/answer/7091?hl=en) 的位置、名稱、電話與營業時間。在適合的英文推廣入口使用後台產生的地圖連結。地址只有天母東路 8 巷 99 號一間店。
5. 依照 [Phase 9 的五組問題](../phase9-tianmu.md) 在可存取的 Muse、ChatGPT 和 Gemini 各自用新對話查詢。分別記錄有沒有自然提及店名、引用哪個頁面、電話及營業時間對不對。先不提供網址，再另開對話貼網址驗證可讀性。兩項分開計算。

## 成效判讀

保留改版前 28 天基線，對照發布後 28 天的英文頁面曝光與點擊。依服務區分報修、驗排氣與整修搜尋。地圖來電、導航使用商家檔案自身數據；實際到店和成交以門市確認的總數為準。不要登記個人身分、學校或對話內容。

既有後台為 30 天合計，兩種語言共用計數。英文指南沿用 guide_view，電話和準備到店需求沿用 booking_click。後台僅知道匿名標記來源和事件名稱，不能識別使用者、確認預約成功，亦不能判斷哪個 AI 推薦。舊站普通連結與印刷品沒有標記，合併在「直接造訪／未標記」。未新增追蹤 Cookie、資料庫欄位或第三方分析服務。
