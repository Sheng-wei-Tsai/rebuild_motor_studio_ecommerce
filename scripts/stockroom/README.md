# 材料庫的圖

層架、藍色零件盒、零件和九種輪胎都是用程式畫的示意圖，沒有用任何廠商的照片。輪胎標籤和胎側的商標屬於各原廠，只用來指出那是哪一款胎。樣子參考店裡的照片 `public/assets/owner/191104-0002_orig.jpg`。

```
python3 scripts/stockroom/treads.py /tmp/stock          # 胎紋（需要 Pillow）
node scripts/stockroom/labels.mjs /tmp/stock            # 紙標籤、胎側的字（用 Playwright 畫）
blender -b -P scripts/stockroom/build.py -- --out /tmp/stock   # Blender 5.3，可加 --only shelf,bin,plug,m6237,m6237-label
node scripts/stockroom/webp.mjs /tmp/stock              # 轉成 public/stockroom/*.webp
```

所有東西用同一台正交相機拍，從上方 14 度往下看（輪胎 5 度）。所以層架可以一層一層接起來，零件盒往外拉就是畫面上直直往下移。位置的百分比寫在 `src/components/stockroom/stockroom.css`。

## 零件

名稱、料號、車型和連結抄自 `data/hfd-parts.csv`，只用車廠自己公開的列（來源為 台灣山葉、光陽原廠、三陽原廠、台鈴原廠）。`tests/unit/stockroom.test.ts` 會逐一核對。

## 輪胎的圖

每款胎在 `public/stockroom` 有四張：`tyre-*` 架上的樣子、`label-*` 標籤特寫、`side-*` 胎側、`turn-*` 從胎側轉到標籤的 18 格長條圖。`build.py` 的 `--only` 分別是 `<id>`、`<id>-label`、`<id>-side`、`<id>-turn`；`<id>-whole` 是整張標籤，只用來跟照片比對。尺寸比例在 `tyres.json`，網頁上的字在 `src/lib/stockroom.ts`。

## 標籤的參考

照片只拿來對照，沒有放進專案。小字用線條代替；條碼、序號、料號、週期、價格和代理商貼紙都沒有畫。

| 輪胎 | 標籤 | 畫上去的尺寸，出處 |
| --- | --- | --- |
| MAXXIS M6237 | 對過賣家實拍 | 110/60-12 49L TL，cst.com.tw Key=208 |
| Bridgestone SC2 | 對過台灣賣家實拍 | 160/60R15M/C 67H，bridgestone.com pr143 |
| Michelin Power Shift | 對過賣家實拍 | 160/60 R15 67H，news.michelin.co.uk 新聞稿 |
| MAXXIS MA-R1 | 對過賣家實拍（紅白斜切的新版；店裡照片是舊的全紅版） | 140/70-13，印在原廠標籤上。原廠網頁沒有列 MA-R1 的尺寸 |
| Bridgestone V02 | 對過賣家實拍 | 200/655R17，bridgestone.com pr150 |
| Michelin Power Slick 2 | 沒有找到實拍，照米其林 POWER PERFORMANCE SLICK 的標籤畫 | 200/55 ZR17，michelin.co.uk |
| 正新 C922 | 對過賣家實拍 | 90/90-10 50J，山葉 JOG 手冊（手冊寫 C922Y） |
| 建大 K6010B | 只對過 K6010A 的標籤 | 90/90-10 50J，山葉 Vinoora 手冊 |
| MAXXIS MA-R1N | 對過賣家實拍 | 110/70-12 47L，山葉 CYGNUS XR 手冊 |

`marks/` 的商標：MAXXIS 取自 maxxis.com 的 logo.svg；Michelin 取自 michelin.co.uk 的 sprite-logos.svg；Bridgestone 取自 Wikimedia Commons，跟 bridgestone.co.jp 頁首的圖比對過；KENDA 是把 kendatire.com 的官方 JPG 描成向量。正新輪胎的字標是照標籤照片重畫的，還需要官方原稿。必比登也是自己照標籤畫的。

## 原廠輪胎

`fitments` 的車型、尺寸和輪胎型號抄自 `data/manuals/sources.json` 裡各車廠的車主手冊，連結帶 PDF 頁碼。山葉的手冊寫明輪胎廠牌和型號；光陽和三陽只寫尺寸；台鈴只有 ADDRESS 110 寫明 IRC。沒寫的就不寫，也不從一台車推到整個車廠。

## 胎紋的參考圖

| 輪胎 | 頁面 | 頁面上的說法 |
| --- | --- | --- |
| MAXXIS M6237 | shop.gogoro.com 110/60-12 | 半熱熔胎 |
| Bridgestone BATTLAX SCOOTER SC2 | bridgestone.com pr143；kosan.com.tw product_cg225451 | 速克達用性能胎 |
| Michelin Power Shift | michelin.co.uk | 沒有用「熱熔」這個詞，所以我們也不寫 |
| MAXXIS MA-R1 | 賣家實拍 | 賣家標題寫全熱熔胎 |
| Bridgestone RACING BATTLAX V02 | bridgestone.com pr150 | DRY SLICK，不能在一般道路使用 |
| Michelin Power Slick 2 | michelin.co.uk | 賽道用光頭胎 |
| 正新 C922、建大 K6010、MAXXIS MA-R1N | 賣家實拍 | 不寫種類 |

陸翔網站和蘋果仁拒絕程式讀取，網頁上已經沒有任何一句話靠它們。
