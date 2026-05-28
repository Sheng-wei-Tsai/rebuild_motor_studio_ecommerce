# Materials Data Sources

The materials admin is ready for inventory tracking, sales movement logging, weekly reports, and low-stock reorder alerts. The starter database intentionally marks most OEM part numbers as `待確認原廠料號` because wrong part numbers can cause incorrect ordering.

Use these catalog sources to verify each part number before changing `sourceStatus` to `verified-oem`.

| Brand | Source | Usage |
| --- | --- | --- |
| SYM | https://www.bike-parts-sym.com/sym-motorcycle | Model lookup, exploded diagrams, OEM references. |
| KYMCO | https://www.kymcopartsonline.com/catalog/ | Scooter model catalog and genuine KYMCO parts lookup. |
| Yamaha | https://global.yamaha-motor.com/business/mc/customer-support/genuine-parts/ | Genuine parts reference and OEM quality guidance. |
| Honda | https://global.honda/en/motorcycle-aftersales/parts-oil.html | Genuine maintenance part categories. |
| Suzuki | https://www.oemmotorparts.com/en/genuine-oem/suzuki | OEM model selection and parts diagrams. |
| Vespa/Piaggio | https://piaggio.genuine-parts-catalogue.com/vespa-scooters | Vespa original spare parts diagrams and catalog. |
| Webike 台灣摩托百貨 | https://exp.webike.tw/ | Taiwan supplier pages with product image, brand, product number, fitment, pricing, and company info. Useful as a supplier reference, not automatic image ownership. |
| KOSO | https://www.koso.com.tw/ | Taiwan aftermarket brand. Webike product pages can be used as supplier references; KOSO pages/manuals should be used for deeper verification. |

## Seeded Real-Source Examples

These are already represented in `src/lib/materials-data.ts` with real supplier image URLs and source pages:

| Item | Brand | Supplier/source page |
| --- | --- | --- |
| DL8-E4410-00 勁戰七代空氣濾清器總成 | YAMAHA 台灣山葉原廠零件 | https://exp.webike.tw/sd/t01060803 |
| BB8-E7641-00 TRICITY 155 皮帶 | YAMAHA 台灣山葉原廠零件 | https://exp.webike.tw/sd/t01029051 |
| 23100-BBA2-900 DOLLAR 125/150 皮帶 | KYMCO 光陽原廠零件 | https://exp.webike.tw/index.php/sd/t01038149 |
| MO067000 內鏈調整器 | KOSO | https://exp.webike.tw/index.php/sd/t00871526 |
| FP073R00 鋁合金開閉盤 | KOSO | https://exp.webike.tw/sd/t00871528 |
| 45105-HKF-000-A JET EURO X 50 前煞車皮 | SYM official parts catalog | https://www.bike-parts-sym.com/sym-motorcycle/scooter_50/2003/JET_EURO_X_50_BL05W6_6_BC_ENGINE/FRONT-BRAKE--MASTER-CYLINDER/86/20/0/86 |

## Image Policy

The app can display supplier-hosted images as references in the admin during data cleanup. Before public production use, choose one:

1. Ask the supplier for permission to use their product images and import them into your own storage.
2. Use the supplier image only internally in the owner/admin dashboard.
3. Replace with shop-owned photos taken after parts arrive.

Do not hotlink external product photos on a public customer-facing page unless the supplier explicitly allows it.

## Import Process

1. Pick one brand and one model family.
2. Confirm year range and engine version from vehicle registration or frame number.
3. Look up the exact OEM part number in the catalog.
4. Update `src/lib/materials-data.ts`:
   - `oemPartNumber`
   - `sourceStatus: "verified-oem"`
   - `fitments`
   - `costTwd`, `retailTwd`, `supplierLeadDays`
5. Add or update unit tests if the category or fitment rules change.

## Production Database Decision

The current implementation uses a seeded in-memory store for development and testing. For real owner use, choose one:

| Option | Good for | Notes |
| --- | --- | --- |
| Supabase Postgres | Fast admin build, auth, database, storage | Recommended for first production version. |
| Vercel Postgres | Simple Vercel-native database | Good if staying fully on Vercel. |
| Existing POS/export CSV | If the shop already has inventory software | We can import daily CSV and avoid duplicate entry. |

Do not rely on the in-memory store for real inventory because serverless deployments can reset memory.
