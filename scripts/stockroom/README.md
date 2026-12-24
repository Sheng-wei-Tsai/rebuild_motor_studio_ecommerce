# 材料庫的圖

層架、藍色零件盒、零件和六種輪胎都是用程式畫的示意圖，沒有用任何廠商的圖片或商標。樣子參考店裡的照片 `public/assets/owner/191104-0002_orig.jpg`。

```
python3 scripts/stockroom/treads.py /tmp/stock          # 胎紋（需要 Pillow）
blender -b -P scripts/stockroom/build.py -- --out /tmp/stock   # Blender 5.3，可加 --only shelf,bin,plug
node scripts/stockroom/webp.mjs /tmp/stock              # 轉成 public/stockroom/*.webp
```

所有東西用同一台正交相機拍，從上方 14 度往下看（輪胎 5 度）。所以層架可以一層一層接起來，零件盒往外拉就是畫面上直直往下移。位置的百分比寫在 `src/components/stockroom/stockroom.css`。

## 零件

名稱、料號、車型和連結抄自 `data/hfd-parts.csv`，只用車廠自己公開的列（來源為 台灣山葉、光陽原廠、三陽原廠、台鈴原廠）。`tests/unit/stockroom.test.ts` 會逐一核對。

## 胎紋的參考圖

| 輪胎 | 頁面 | 頁面上的說法 |
| --- | --- | --- |
| MAXXIS M6237 | shop.gogoro.com 110/60-12 | 半熱熔胎 |
| Bridgestone BATTLAX SCOOTER SC2 | bridgestone.com pr143；kosan.com.tw product_cg225451 | 速克達用性能胎 |
| Michelin Power Shift | michelin.co.uk | 沒有用「熱熔」這個詞，所以我們也不寫 |
| MAXXIS MA-R1 | maxxis-moto.com.tw（陸翔） | 國產第一款全熱溶性能胎 |
| Bridgestone RACING BATTLAX V02 | bridgestone.com pr150 | DRY SLICK，不能在一般道路使用 |
| Michelin Power Slick 2 | michelin.co.uk | 賽道用光頭胎 |

陸翔網站拒絕程式讀取，MA-R1、MA-SP 和兩篇部落格的內容是從搜尋結果的摘要看到的，請人工打開頁面再確認一次。
