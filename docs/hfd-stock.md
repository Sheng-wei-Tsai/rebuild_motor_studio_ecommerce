# 好發達離線材料與庫存

執行 `python3 scripts/hfd-catalog.py --test` 後開啟 `out/hfd.html`。車系篩選顯示目前收錄範圍，點選車型可查原始資料。訂料前請核對年式、機號與包裝規格。供應商品號可能是副廠配件，不能當作原廠料號使用。

## 店主電腦

1. 首次建立帳本時執行 `python3 scripts/hfd-stock.py init`。由店主自行設定 PIN。已有帳本可跳過這一步。
2. 在已安裝本專案相依套件的電腦執行 `npm run stock`，再開啟 [本機材料庫存](http://127.0.0.1:3108/admin/stock)。這個指令只綁定本機，請勿轉發連接埠或透過公開代理提供服務。
3. 輸入「GP 火星塞」、「台鈴 SUI 來令片」或料號。選取結果後核對來源與車型。相同規格在不同車廠下會分開記帳，跨品牌共用實物時請勿重複入庫。
4. 登入後，進貨需填實際單位進價、供應商與單號。選「開工單」後，可在「未結工單」選單選單號，只顯示該車型可用的材料。領料、退料、結案均需確認，結案後無法退料。
5. 「異動紀錄」可查最近 200 筆，包含進貨單號、工單、到貨數量與成本。更早紀錄可用命令列 ledger 查閱。操作完請登出。重整頁面要重新登入，帳本資料會保留。

一般網頁啟動時沒有指定 HFD_STOCK_DB，只能查公開目錄。本機頁面沿用命令列的 SQLite 與店主 PIN。工作階段限時 15 分鐘，無法取代正式多使用者授權、資料庫和備份。請勿將 PIN 或帳本提交至版本庫。

## 資料來源與更新

- [三陽](https://tw.sym-global.com/service)、[光陽](https://www.kymco.com.tw/static/loveCar/oil/)及[台鈴](https://www.suzukimotor.com.tw/download_manual_beta.html)的油品目錄及車主手冊。手冊頁碼按 PDF 順序計算。電瓶、火星塞等規格可能對應多種商品，部分舊油品可能停售。
- [Webike](https://exp.webike.tw/parts/br/t613867?limit=100) 的皮帶與其他商品採用完整供應商品號，保留星號、小數點與大小寫。帳本鍵統一大寫。
- [NCY](https://www.ncy-motor.com.tw/cht/motorcycle-brake-pads.htm) 副廠來令片以國內車種與前後輪標示配對。執行 `python3 scripts/hfd-ncy.py` 會重用 data/parts-raw/ncy 的頁面快取，若需重新抓取先移走舊快取。輸出 review.csv 僅供覆核，不自動匯入。核對原頁後才將新增列放入 data/parts-raw/new.csv 並執行 hfd-merge-parts.py。新車型另更新車系對照和驗收數量。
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
