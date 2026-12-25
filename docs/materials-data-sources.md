# 零件資料來源

只採用台灣原廠公開的資料。規則寫在 `scripts/hfd_sources.py`，匯入時逐列檢查，標籤或網域不符就整批拒絕。

| 標籤 | 品牌 | 網域 | 內容 |
| --- | --- | --- | --- |
| 台灣山葉 | YAMAHA | www.yamaha-motor.com.tw | 零件目錄 PDF |
| 三陽原廠 | SYM | tw.sym-global.com | 車主手冊 PDF |
| 光陽原廠 | KYMCO | www.kymco.com.tw | 油品目錄網頁 |
| 光陽手冊 | KYMCO | www.kymco.com.tw | 使用手冊 PDF |
| 台鈴原廠 | SUZUKI | www.suzukimotor.com.tw | 車主手冊 PDF |

目前 `data/hfd-parts.csv` 有 4,588 列，1,378 組品牌加料號。更新方式見 [hfd-stock.md](hfd-stock.md)。

## 不採用

- 副廠與經銷商網站，包含 NCY、KOSO、Webike。
- 海外零件目錄。海外規格的料號可能與台灣車不同。
- 沒有公開台灣料號的車款，例如本田與偉士牌。請用車身號碼問原廠，不用相近車款代替。

目錄沒有價格。進價由店主在帳本登錄，售價由店主在估價時輸入。

## 示範庫存

`src/lib/materials-data.ts` 是 `/admin/materials` 的模擬資料，正式環境不開放。裡面仍有 Webike 與 KOSO 的連結、圖片和價格，不能當作料號、售價或適配依據，也不要用 `npm run seed:db` 匯入正式資料庫。

## 圖片

外部商品照片不放在公開頁面，除非供應商書面同意。請用店內自己拍的照片。
