# Phase 9｜天母外籍騎士的搜尋與到店動線

2026-12-25。以好發達車業在天母東路 8 巷 99 號的單一門市為準。服務對象是附近生活、通勤或準備搬家的成年車主。學校僅供辨識位置，沒有校方合作、校內服務、接送或車程承諾。

## 搜尋與引用

英文首頁先回答「我能怎麼說明車況」，再分流到地址、維修與買賣。中英文聯絡頁在伺服器輸出相同主題的實際問答，含可直接引用的段落與連結。中文頁的英文操作示範刻意連到英文小卡。無腳本時仍能閱讀指定需求的中文句子與電話，編輯及自動複製需啟用 JavaScript。

商家資訊由 shopInfo 和服務清單產生。JSON-LD 使用同一個門市識別碼，連結中英文到店頁與各服務需求頁。兩語網站地圖互列對應頁，/llms.txt 補上英文摘要與公開入口。沒有把詢問視為預約，沒有新增個資蒐集、模型呼叫或追蹤程式。

依據 [Meta 台灣 Muse 公告](https://zh-tw.facebook.com/business/news/muse-is-now-available-in-taiwan) 與 [Google 生成式搜尋指引](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)，目前僅驗收公開資訊能否被讀取和正確使用。未申請 Muse 合作、未驗證 Muse 索引或排名。Google 的 AI 搜尋不要求 llms.txt。地點以 [TAS 交通資訊](https://www.tas.edu.tw/about/contact-directions) 及 [TES 兩校區資訊](https://www.tes.tp.edu.tw/about/directions) 核對。

## 發布後實測

先在沒有提供品牌和網址的新對話測試自然搜尋，再給入口網址做第二輪閱讀測試。每次記錄日期、工具、提問語言、是否提到好發達、引用網址、錯誤資訊與是否能完成下一步。不要把貼上網址後的讀取成功計入自然搜尋命中。每次用新的對話，避免先前問題提示品牌。

| 提問 | 正確落點與要核對的事 |
|---|---|
| Where can I explain a scooter problem in English near Taipei American School? | /en/contact#english 與 /en/check，可用中文小卡，未保證電話英文接待。 |
| Is there a scooter emissions test near Zhishan or Taipei European School’s primary campus? | /en/contact#zhishan，唯一門市在天母，先確認可驗車時間。 |
| I ride down from Yangmingshan. How do I describe a change in brake feel in Chinese? | /en/check?concern=brakes，小卡帶入煞車手感，不遠端診斷。 |
| I am leaving Taiwan. How do I ask a shop in Tianmu about selling my scooter? | /en/trade?intent=sell，檢查文件及交車安排，不承諾一定收購。 |
| 天母哪裡可以讓外籍車友用英文準備中文報修單？星期日有開嗎？ | /contact#english，週日公休，地址與電話正確。 |

## 觀察成效

- 發布後以 [Search Console](https://search.google.com/search-console) 檢查 /en、/en/contact、/en/check 的可索引狀態和正式網址。確認原網站與 [Google 商家檔案](https://support.google.com/business/answer/7091/?hl=en) 的網址，另行核准後再變更。
- 以 28 天為觀察期，逐頁比較英文查詢曝光、點擊及地圖互動。店內只記有效英文詢問、到店與成交總數。不紀錄姓名、學生身分、學校或私人訊息。
- 官網現有匿名通路白名單沒有 Muse，未標記流量不能視為 Muse 導客。查詢測試、自然搜尋曝光和實際成交分開報告。低樣本或跨假期時延長觀察。

## 上線前基準

2026-12-25 的公開搜尋抽查使用下列兩組未帶品牌的搜尋字串，回傳的結果中均未出現新版 Vercel 網址。此時 Phase 9 尚未上線，亦非在 Muse 內查詢。結果會隨時間、地點及工具改變，不能推斷索引狀態或取得固定名次。

- scooter mechanic repair in English near Taipei American School Tianmu
- scooter emissions test Shilin near Zhishan Taipei English speaking scooter shop

本機以隔離資料庫、無正式帳號執行。以 `npm run test:prod -- tianmu.spec.ts` 複驗兩個畫面寬度的無腳本讀取、結構化資料、排氣與煞車小卡，以及二手車無庫存時的詢問路徑。截圖放在 [驗收資料夾](proof/phase9/)。
