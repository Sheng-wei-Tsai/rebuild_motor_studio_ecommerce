# 好發達離線材料與庫存

執行 `python3 scripts/hfd-catalog.py --test` 後開啟 `out/hfd.html`。車系篩選顯示目前收錄範圍，點選車型可查原始資料。訂料前請核對年式、機號與包裝規格。供應商品號可能是副廠配件，不能當作原廠料號使用。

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
