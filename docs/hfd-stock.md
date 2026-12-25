# 好發達離線材料與庫存

執行 `python3 scripts/hfd-catalog.py --test` 後開啟 `out/hfd.html`。車系篩選顯示目前收錄範圍，點選車型可查原始資料。訂料前請核對年式、機號與包裝規格。目錄只有台灣原廠公開的 4,588 列資料，共 1,378 組品牌加料號。

## 店主電腦

1. 首次建立帳本時執行 `python3 scripts/hfd-stock.py init`。由店主自行設定 PIN。已有帳本可跳過這一步。
2. 在已安裝本專案相依套件的電腦執行 `npm run stock`，再開啟 [本機材料庫存](http://127.0.0.1:3108/admin/stock)。這個指令只綁定本機，請勿轉發連接埠或透過公開代理提供服務。
3. 輸入「GP 火星塞」、「台鈴 SUI 來令片」或料號。選取結果後核對來源與車型。相同規格在不同車廠下會分開記帳，跨品牌共用實物時請勿重複入庫。
4. 登入後，進貨需填實際單位進價、供應商與單號。選「開工單」後，可在「未結工單」選單選單號，只顯示該車型可用的材料。領料、退料、結案均需確認，結案後無法退料。
5. 「異動紀錄」可查最近 200 筆，包含進貨單號、工單、到貨數量與成本。更早紀錄可用命令列 ledger 查閱。操作完請登出。重整頁面要重新登入，帳本資料會保留。

一般網頁啟動時沒有指定 HFD_STOCK_DB，只能查公開目錄。本機頁面沿用命令列的 SQLite 與店主 PIN。工作階段限時 15 分鐘，無法取代正式多使用者授權、資料庫和備份。請勿將 PIN 或帳本提交至版本庫。

## 資料來源與更新

- [三陽](https://tw.sym-global.com/service)、[光陽](https://www.kymco.com.tw/static/loveCar/oil/)及[台鈴](https://www.suzukimotor.com.tw/download_manual_beta.html)的油品目錄及車主手冊。手冊頁碼按 PDF 順序計算。電瓶、火星塞等規格可能對應多種商品，部分舊油品可能停售。
- 只收五個來源標籤：台灣山葉、三陽原廠、光陽原廠、光陽手冊、台鈴原廠，網址須在各原廠的台灣官網。規則寫在 `scripts/hfd_sources.py`，建目錄、合併新料號與開帳本都會檢查。有一列不符就整批拒絕，不會略過。
- 合併新料號執行 `python3 scripts/hfd-merge-parts.py 新增檔.csv`。新車型另更新 `data/hfd-series.csv` 和驗收數量。
- 2026 年 12 月移除 2,153 列副廠與經銷商資料（NCY 1,898、Webike 255），保留的 4,588 列逐字未改。只有那兩個來源的車型也一起離開目錄，缺口記在 `data/hfd-parts-gaps.csv`，不用相近車款補。
- 目錄以品牌和代碼分組，來源主表每列保留一個型式、一個品名及查核網址。匯入的六欄均不可含半形逗號、雙引號或換行。執行 `python3 scripts/hfd-catalog.py --test` 可驗證格式、SQLite 完整性與兩種螢幕的查詢功能。

## 在暫存目錄練習

下列數字只用於示範。請在同一個終端機執行，依提示輸入至少六碼的 PIN。每次新異動需指定唯一識別碼，重送相同操作時沿用原識別碼。

```sh
demo_dir=$(mktemp -d)
hfd_demo_stock() { python3 scripts/hfd-stock.py --db "$demo_dir/training.sqlite" "$@"; }
hfd_demo_stock catalog 2JS-E7641-10
hfd_demo_stock init
hfd_demo_stock add-user tech1 tech
hfd_demo_stock receive YAMAHA:2JS-E7641-10 'NXC125SA B2J3' 2 500 測試供應商 P1 P1-1
hfd_demo_stock open-wo W1 YAMAHA 'NXC125SA B2J3' W1-open
hfd_demo_stock --user tech1 issue W1 YAMAHA:2JS-E7641-10 1 W1-pick
hfd_demo_stock stock
hfd_demo_stock --user tech1 return-part W1 YAMAHA:2JS-E7641-10 1 W1-return
hfd_demo_stock close-wo W1 W1-close
hfd_demo_stock ledger W1
hfd_demo_stock audit
```

店主可以看成本、進貨和盤點。技師只能查數量、未結案工單與領退料紀錄，並在開放工單領退料。盤點使用 `count 品牌:料號 實數 原因 異動編號`。帳面為零時請憑進貨單入帳。核帳回傳 `[]` 表示帳本與庫存相符。

## 使用限制

省略 `--db` 時使用本機 `var/hfd-stock/real.sqlite`。首次初始化為空庫存。此檔案與 Next.js 模擬工單分開，沒有雲端同步。PIN 只管制程式內操作，有檔案權限的人可以直接讀取 SQLite。請限制電腦帳號和備份存取，工單只填代號，不要輸入個資。

## 目錄已移除的舊料號

舊帳本若有 NCY 或 Webike 的料號，照常開啟，歷史紀錄不改寫。這些料號登入後會列出，標示為舊料號。

- 可以查帳、盤點、退料、結案，也可以用「出清」領到未結工單。出清須填原因，不檢查車型。
- 不能再進貨、登錄報價或設定補貨，也不會出現在補貨清單。
- 命令列為 `python3 scripts/hfd-stock.py sell-off 工單 品牌:料號 數量 原因 異動編號`。
- 工單的車型若已離開目錄，不能再領一般材料。請先退料或結案，再用目錄內的型式開新工單。

換用新版前，先複製一份帳本，用 `--db 副本路徑` 執行 `audit` 和 `stock` 核對，再開正式帳本。

## 比價與低庫存補貨

1. 店主登入後選取本地材料，從「庫存操作」選「登錄報價」。同一供應商請用固定名稱，輸入同一包裝單位的新台幣單價。報價不影響成本或數量。
2. 「供應商比價」按品牌及料號列出各家的最近進價及最近報價，每家以較晚登錄的一筆排序。比價涵蓋完整進貨歷史，不受畫面最近 200 筆限制。價格未自動計入運費、稅差、折扣、最小訂購量及有效期限，請向供應商確認。
3. 「補貨設定」可逐項指定安全量和較高的目標量。兩欄都設 0 即停用。沒有設定的品項不提醒。設定後未入帳的品項以 0 件計，應先核對實物。
4. 帳面量小於或等於安全量時，清單顯示目標量減帳面量，估價以最低參考單價乘缺額。尚無價格的品項顯示待詢價。清單不會寄送或扣款，也不含在途量。到貨後點「比價與進貨」核對實收數量並填入實際進價、供應商、單號，超過安全量便移出提醒。

## 台灣原廠手冊與料號

目錄只收台灣國內來源：台灣山葉零件目錄、光陽／三陽／台鈴官網的車主手冊、保養手冊與油品目錄。舊號可能停產或更替。品名寫「手冊型號」或「手冊規格」的是規格代碼，不是訂貨料號。

更新時在獨立暫存目錄下載官方 PDF，勿把 PDF 或快取提交進版本庫。需要 curl 及 Poppler pdftotext。台灣山葉目錄用 `scripts/hfd-stage-pdfs.py` 依封面代碼歸檔，再用 `scripts/hfd-extract-yamaha.py` 抽出常用耗材；封面須含 TAIWAN。光陽手冊見 https://www.kymco.com.tw/manuals ，三陽手冊見 https://tw.sym-global.com/service ，台鈴手冊見 https://www.suzukimotor.com.tw/download_manual_beta.html 。每列保留官方 `#page=N` 連結。原始 PDF 文字層可能有誤，請依頁碼核對後再合併。更新後執行 `python3 scripts/hfd-catalog.py --test`。

## 現場估價

`/admin/quote` 用同一份目錄，登入方式與其他後台相同，手機可用。流程是找車款、勾原廠料號、填數量與單價、加工資、選有效日、複製文字到 LINE。

- 價格全部由店主輸入，系統不建議、不記住。沒填單價的項目寫「待確認」，不算進合計，合計會標示不完整。
- 單價為整數元，最多 999,999。數量 1 到 99。一張最多 40 項零件、10 筆工資，有效日最長 60 天。
- 沒有姓名、電話、車牌欄位。工資項目裡看似電話或車牌的文字會先遮蔽，遮蔽無法抓到所有寫法。
- 估價只在開著的頁面裡，沒有送到伺服器，也沒有存在手機。關掉、重新整理或手機系統收掉分頁就沒了，請先複製再切到 LINE。
- 不讀帳本數量，也不扣料。領料仍在 `/admin/stock` 或命令列操作。
