# Taiwan Motorcycle Parts Database — Build Plan

Goal: replace the seeded in-memory `materialParts` array with a real Supabase Postgres database
populated with verified OEM part data for all 6 brands (SYM, KYMCO, YAMAHA, HONDA, SUZUKI, VESPA).

---

## 1. Data Sources Per Brand

| Brand | Primary catalog | Price / stock lookup | Notes |
|---|---|---|---|
| **SYM** | https://bike-parts-sym.com/sym-motorcycle | https://parts.sym-global.com | Navigate: brand → model → displacement → year → system → exploded diagram → OEM number |
| **KYMCO** | https://kymcopartsonline.com/catalog/ | https://kymco.com.tw/customer | Model → year → system → diagram |
| **YAMAHA** | https://webike.tw/genuineparts/inquire/YAMAHA | https://yamaha-motor.com.tw/accerssie/partsSearch | Official price query by part number; webike has Taiwan OEM catalog |
| **HONDA** | https://hondappsv.com/engines/catalogue/TWN/zh-tw/ | https://webike.tw/genuineparts/inquire/HONDA | Official Honda global catalog, TWN locale — exploded SVG diagrams with OEM numbers |
| **SUZUKI** | https://webike.tw/genuineparts/inquire/SUZUKI | https://suzukimotor.com.tw | Taiwan Suzuki (台鈴) models; webike has OEM lookup |
| **VESPA** | https://vespastore.com.tw | https://vespa.com/tw_ZH/after-sales/original-spare-parts/ | Official Taiwan store; Piaggio catalog linked on product pages |

**Aggregator (use first):**
- **Webike TW** `exp.webike.tw` — Taiwan market OEM parts for all brands, structured product pages
  with: OEM part number, brand, model fitment, supplier price, product image, category.
  Already used in seeded data. Best single source to bootstrap all 6 brands.

---

## 2. Data to Collect Per Part

Matches the existing `MaterialPart` type in `src/types/materials.ts`.

```
oemPartNumber     — exact OEM code (e.g. DL8-E4410-00)
brand             — SYM | KYMCO | YAMAHA | HONDA | SUZUKI | VESPA
nameCn            — Chinese part name
nameEn            — English part name
category          — engine | brake | transmission | filter | electrical | body | ...
fitments[]        — [ { brand, model, yearRange, engineCc } ]
costTwd           — wholesale cost (TWD)
retailTwd         — retail price (TWD)
supplierLeadDays  — typical days to receive
sourceUrl         — catalog page URL
sourceStatus      — verified-oem | needs-verification
dataSourceName    — e.g. "Webike TW" | "Honda hondappsv.com TWN"
```

---

## 3. Collection Strategy

### Phase 1 — Bootstrap via Webike TW (all 6 brands, ~2–4 weeks manual + semi-auto)

Webike TW product pages are the fastest way to get structured Taiwan OEM data.

**Semi-automated approach:**

```
scripts/scrape-webike.ts
```

1. Browse brand pages:
   - `exp.webike.tw/genuineparts/br/300`  → HONDA
   - `exp.webike.tw/genuineparts/br/847`  → YAMAHA
   - `exp.webike.tw/genuineparts/inquire/SUZUKI`
   - `exp.webike.tw/genuineparts/inquire/KYMCO`
   - `exp.webike.tw/genuineparts/inquire/SYM`
2. Extract per product page:
   - OEM part number
   - Part name (zh + en)
   - Brand / model fitment chips
   - Price
   - Image URL (internal use only — see image policy)
3. Output `data/webike-raw.json`
4. Human review: mark each row `verified-oem` or `needs-verification`
5. Import into Supabase

**Tools:**
- Playwright (JS-heavy pages, login may be required for price)
- Rate-limit: 1 req / 2s, `User-Agent` as real browser
- Respect `robots.txt` — check before running

> **Legal note:** Webike TW data is for private internal inventory only.
> Do not re-publish OEM numbers or images publicly without permission.

### Phase 2 — Official Catalog Cross-Reference (verify OEM numbers)

For each part number found in Phase 1, verify against the official brand catalog:

| Brand | Verification URL pattern |
|---|---|
| SYM | `bike-parts-sym.com/sym-motorcycle/{model-family}/{year}/{model}/{system}/{diagramId}` |
| Honda | `hondappsv.com/engines/catalogue/TWN/zh-tw/{modelCode}/` — click through to exploded diagram |
| YAMAHA | `yamaha-motor.com.tw/accerssie/partsSearch` — enter part number, confirms price & availability |
| KYMCO | `kymcopartsonline.com/catalog/` — navigate model → system → diagram |
| SUZUKI | Via Webike lookup; no public exploded catalog found for 台鈴 Taiwan models |
| VESPA | `vespastore.com.tw` product pages have Piaggio OEM numbers |

Update `sourceStatus` from `needs-verification` → `verified-oem` after cross-check.

### Phase 3 — Enrich with Shop-Specific Data (ongoing)

After each real parts order:
- Update `costTwd` from actual invoice
- Update `supplierLeadDays` from actual delivery
- Add real `location` (shelf code)
- Record `stockOnHand` from physical count

---

## 4. Category Priority for Haofada

Focus collection on categories most ordered by this shop:

1. **Transmission** — CVT belts, rollers, clutch shoes (high turnover, all brands)
2. **Filter** — air filter, oil filter (every 3000km service)
3. **Brake** — front/rear pads, brake fluid
4. **Engine oil** — already tracked (Würth / standard grades)
5. **Spark plug** — NGK / Denso, model-specific fitment
6. **Electrical** — CDI, regulator, starter motor
7. **Body** — fairing clips, mirrors (lower priority)

Models to cover first (high-frequency service at this shop):
- SYM: DRG BT, Jet SL, 野狼 125
- KYMCO: MANY 125, S-KIMO, 光陽新名流
- YAMAHA: 勁戰 七代, NMAX 155, TMAX
- HONDA: PCX 125, CB系列, 50cc 步道車
- SUZUKI: Swish 125, Address 110
- VESPA: GTS 300, Sprint 150

---

## 5. Scraper Tech Stack

```
scripts/
  scrape-webike.ts        ← Playwright scraper for webike.tw OEM catalog
  scrape-sym-catalog.ts   ← bike-parts-sym.com exploded diagram walker
  transform-to-schema.ts  ← raw JSON → MaterialPart[] with validation
  seed-supabase.ts        ← import verified JSON into Supabase parts table
```

Dependencies (add to devDependencies):
```json
"@playwright/test": "^1.x",
"zod": "^3.x"   (already likely present for validation)
```

Scraper output format (`data/parts-raw/{brand}.json`):
```json
[
  {
    "oemPartNumber": "DL8-E4410-00",
    "brand": "YAMAHA",
    "nameCn": "勁戰七代空氣濾清器總成",
    "sourceUrl": "https://exp.webike.tw/sd/t01060803",
    "retailTwd": 580,
    "fitments": [{ "model": "勁戰七代", "yearRange": "2022-2024", "engineCc": 125 }],
    "verified": false
  }
]
```

---

## 6. Database Migration (current → Supabase)

Current state: `src/lib/material-store.ts` is in-memory.

Migration steps:

1. **Create Supabase project** (or use existing one from launch-decisions.md)
2. **Apply schema migration:**

```sql
CREATE TABLE material_parts (
  id                  TEXT PRIMARY KEY,
  sku                 TEXT UNIQUE NOT NULL,
  brand               TEXT NOT NULL,
  name_cn             TEXT NOT NULL,
  name_en             TEXT NOT NULL,
  category            TEXT NOT NULL,
  oem_part_number     TEXT,
  source_status       TEXT NOT NULL DEFAULT 'needs-verification',
  source_url          TEXT,
  data_source_name    TEXT,
  unit                TEXT NOT NULL DEFAULT 'pcs',
  cost_twd            INTEGER,
  retail_twd          INTEGER,
  stock_on_hand       INTEGER NOT NULL DEFAULT 0,
  reorder_point       INTEGER NOT NULL DEFAULT 0,
  reorder_quantity    INTEGER NOT NULL DEFAULT 0,
  supplier_name       TEXT,
  supplier_lead_days  INTEGER,
  location            TEXT,
  created_at          TIMESTAMPTZ DEFAULT now(),
  updated_at          TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE material_fitments (
  id          SERIAL PRIMARY KEY,
  material_id TEXT REFERENCES material_parts(id) ON DELETE CASCADE,
  brand       TEXT NOT NULL,
  model       TEXT NOT NULL,
  year_range  TEXT,
  engine_cc   INTEGER,
  note        TEXT
);

CREATE TABLE material_movements (
  id              TEXT PRIMARY KEY,
  material_id     TEXT REFERENCES material_parts(id),
  type            TEXT NOT NULL,  -- sale | purchase | adjustment | reservation
  quantity        INTEGER NOT NULL,
  happened_at     TIMESTAMPTZ NOT NULL,
  unit_price_twd  INTEGER,
  service_order_id TEXT,
  note            TEXT
);
```

3. **Replace `material-store.ts`** with Supabase client calls (using `@supabase/supabase-js`)
4. **Seed from JSON** using `scripts/seed-supabase.ts`
5. **Set env vars**: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` in Vercel

---

## 7. Execution Sequence

| Step | Action | Who | Time estimate |
|---|---|---|---|
| 1 | Set up Supabase project, apply SQL schema | Dev | 1 day |
| 2 | Wire `material-store.ts` to Supabase | Dev | 1–2 days |
| 3 | Write + run `scrape-webike.ts` for all 6 brands | Dev | 2–3 days |
| 4 | Human review: mark verified parts | Owner/dev | ongoing |
| 5 | Run `scrape-sym-catalog.ts` for SYM model families | Dev | 1 day |
| 6 | Cross-reference Honda via hondappsv.com | Dev | 1–2 days |
| 7 | Seed verified JSON into Supabase | Dev | 0.5 day |
| 8 | Physical stock count → update `stock_on_hand` | Owner | 1 day |
| 9 | Replace seeded mock data in app | Dev | 0.5 day |
| 10 | Confirm OEM numbers for top 20 SKUs with supplier | Owner | ongoing |

---

## 8. Open Questions for Owner

Before running scrapers:

1. Which **models** does this shop service most? (prioritize collection)
2. Does the shop have an existing **parts order history** (CSV/Excel from supplier)?
   If yes — this is faster than scraping; we import directly.
3. Is there a **preferred parts supplier** with an export or API?
   (Some Taiwan distributors have dealer portals with CSV export)
4. Confirm **cost prices** — scraped retail prices ≠ shop wholesale cost.
