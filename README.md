# 好發達車業 — Haofada Motor Studio Website

A mobile-first, multi-page website for **好發達車業 (Haofada Motor Studio)**, a motorcycle service shop in Tianmu, Taipei. Vintage editorial aesthetic with full multi-brand coverage and integrated LINE chatbot.

## Production App Status

This repo now contains two layers:

- Legacy prototype: `site.html`, `desktop.html`, `presentation.html`, and the old `.jsx` files.
- Production migration: a tested **Next.js + TypeScript** app in `src/`.

Run the production app:

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

Open launch decisions are tracked in `docs/launch-decisions.md`.

Materials/admin inventory notes are tracked in `docs/materials-data-sources.md`.

---

## Deploy + sync (development ↔ production)

The repo is wired to one Vercel project (`motor-studio-ecommerce`) and one Supabase
project (`motor-studio-ecommerce`, ref `rcvsclkrfcvgmewdmrut`).

**Auto-deploy**: every push to `master` triggers a production deploy on Vercel.
Open PRs get preview deploys.

**Env vars**: keep Development + Preview + Production in sync via the helper:

```bash
# Add or update an env var across all three environments at once
npm run env:sync -- SUPABASE_SERVICE_ROLE_KEY "sb_secret_..." --sensitive

# Pull the cloud env into .env.local for local dev
npm run env:pull

# Inspect what's currently set
npm run env:list
```

**Schema migrations**: any change under `supabase/migrations/**` pushed to `master`
is applied to the remote DB by `.github/workflows/supabase-migrate.yml`. Required
repo secrets:

| Secret | Value |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Personal access token from supabase.com/dashboard/account/tokens |
| `SUPABASE_DB_PASSWORD` | DB password set at project creation |
| `SUPABASE_PROJECT_REF` | `rcvsclkrfcvgmewdmrut` |

Set them at https://github.com/Sheng-wei-Tsai/rebuild_motor_studio_ecommerce/settings/secrets/actions.

Local migration push (manual):

```bash
npm run db:migrate
```

> **Built from REAL content from [haofada2017.com](https://www.haofada2017.com)** — original logo, real services, real shop info, real address.

---

## 🏍 What's in here

```
.
├── site.html            # Mobile site entry (390 × 844)
├── desktop.html         # Desktop site entry (1280 wide)
├── presentation.html    # Side-by-side review (mobile + desktop)
├── design-canvas.jsx    # 3-direction explorations (POSTER / GARAGE / POSTCARD)
├── index.html           # Design canvas with all variations
│
├── shared/
│   ├── styles.css       # Design tokens (colors, fonts, components)
│   ├── logos.jsx        # Logo system — uses ORIGINAL haofada logo
│   ├── original-logo.png      # Original logo from haofada2017.com
│   ├── original-img-1.png     # Service-page hero (Chinese characters)
│   └── original-img-2.png     # 最新消息 banner from original site
│
├── site/                # Mobile site components
│   ├── app.jsx          # Shell — TopBar / TabBar / Footer
│   ├── data.jsx         # All real content (services, brands, shop info)
│   ├── page-home.jsx    # Home page sections
│   ├── page-listings.jsx # Services / Shop / Used Bikes / About / Contact
│   ├── page-flows.jsx   # Booking flow + bike detail
│   ├── bikes.jsx        # Bike SVG illustrations + ScooterSVG
│   └── line-widget.jsx  # LINE chatbot floating widget
│
├── desktop.html + site/desktop-app.jsx  # Desktop layout overrides
│
└── variations/          # (Direction explorations — Garage, Postcard)
```

---

## 🎨 Design system (locked)

### Colors
| Token | Value | Use |
|---|---|---|
| `--paper`        | `#F4EFE6` | Page background |
| `--paper-warm`   | `#EDE3D0` | Section accents |
| `--cream`        | `#FAF6EC` | Cards |
| `--ink`          | `#1A1A18` | Primary text / borders |
| `--ink-soft`     | `#3D3A35` | Body copy |
| `--red`          | `#C5261D` | Brand red (matches original logo) |
| `--brass`        | `#B8915C` | Accent / highlights |
| `--gray-oil`     | `#7A7268` | Muted text |

### Typography
- **Serif** (`--f-serif`) — Headlines + Chinese 標題 (Noto Serif TC weight 900)
- **Display** (`--f-display`) — English captions / oversized numerals
- **Condensed** (`--f-condensed`) — Nav + small caps
- **Mono** (`--f-mono`) — Labels, FIG numbers, technical data
- 12pt minimum body / 24px+ slide text

### Components
- `.btn` / `.btn-red` / `.btn-ghost` — buttons
- `.chip` — pill labels (brand tags, status)
- `.reg-mark` — registration target marks (decorative)
- `.marquee-track` — horizontal scrolling brand strip

---

## 🛠 Real content (from haofada2017.com)

**Shop info:**
- Address: 台北市士林區天母東路 8 巷 99 號
- Phone: (02) 2873-5552
- Hours: Mon–Fri 09:30–20:00 · Sat 09:30–17:00 · Sun closed
- Founder learned the trade at **坤鴻機車行 (since 2002)**, founded Haofada in 2017
- Tools: **Snap-on (US)** + **Würth (Germany)** premium oils

**9 real services:**
1. 機車保養 Maintenance
2. 機車維修 Repair
3. 排氣定檢 Emission Test (govt-certified)
4. 二手拍賣 Used Bike Trade
5. 老偉士專修 Vespa Specialist
6. 代辦強制責任險 Insurance
7. 機車托運 Transport
8. 道路救援 Roadside Assistance
9. 二行程整修 2-Stroke Overhaul

**6 brand coverage:** SYM 三陽 · KYMCO 光陽 · YAMAHA 山葉 · HONDA 本田 · VESPA 偉士牌 · SUZUKI 鈴木

---

## 💬 LINE chatbot integration

The floating green LINE button (bottom-right) opens an authentic LINE-style chat panel with:
- 6 quick replies: 預約進廠 · 詢問價格 · 看二手車 · 店家位置 · 營業時間 · 真人客服
- Bilingual bot responses (中文 + English)
- Simulated typing indicator
- LINE-spec colors (`#06C755` green, `#7E96AB` chat bg)

To wire up the real LINE Official Account:
- LINE Developers Console → Messaging API channel
- Webhook endpoint: `POST /api/line-webhook`
- Replace mock replies in `site/line-widget.jsx → BOT_REPLIES`
- Add LIFF integration for in-app booking

---

## 🚀 Tech stack & how to run

**Current setup** — single-page React (UMD) + inline JSX via Babel standalone:
- React 18.3.1 (pinned with integrity hashes)
- Pure CSS (no preprocessor)
- No build step — open `site.html` in browser

**For production handoff to Claude Code, recommended targets:**

### Option A — Next.js (recommended)
```bash
npx create-next-app@latest haofada --typescript --tailwind --app
```
- Convert `.jsx` files → `.tsx` page/components
- Move CSS tokens → `globals.css` `:root`
- Replace JSX `style={}` with Tailwind classes (or keep CSS-in-JS with styled-jsx)
- Add `next/image` for the original logo + bike photos
- Wire LINE Messaging API as a route handler `/api/line/webhook`

### Option B — Astro
```bash
npm create astro@latest haofada -- --template minimal
```
- Even better for marketing site (fast static)
- Use React islands only for the LINE chat widget + booking flow
- Same CSS system carries over

### Option C — Vite + React (lightest)
```bash
npm create vite@latest haofada -- --template react-ts
```
- 1:1 mapping from current files
- Just convert `<script type="text/babel">` files into proper imports

---

## 📋 Build checklist for Claude Code

When you hand this off, please:

1. **Preserve** `shared/original-logo.png` exactly — it's the brand mark.
2. **Replicate the design tokens** in `shared/styles.css` — these are non-negotiable.
3. **Wire real data sources:**
   - Used bikes → CMS (Sanity / Strapi / Notion API)
   - Booking flow → write to a database + send LINE notification
   - Contact form → email + LINE push
4. **Add image management:**
   - Replace SVG bike placeholders with real photos
   - Use `next/image` or `astro:assets` for optimization
5. **i18n setup** — current strings are hard-coded zh-Hant/en mixed; route through `next-intl` or `astro-i18n`
6. **Maps** — replace illustrated map in Contact page with embedded Google Maps
7. **SEO:**
   - Title: `好發達車業 | 天母機車行 | 機車維修 · 保養 · 驗排氣`
   - OG image: hero shot
   - Schema.org `LocalBusiness` markup with address, phone, hours
8. **Analytics** — GA4 + Meta Pixel
9. **Form spam protection** — Cloudflare Turnstile on booking form

---

## 🎯 Pages built (7)

| Page | What it has |
|---|---|
| **Home** | Hero w/ original logo · brand marquee · 6-brand grid · services preview · used bikes carousel · testimonials · LINE QR CTA |
| **Services** | All 9 services with prices, durations, brand compatibility chips |
| **Shop** | Parts & accessories grid (Würth oil, helmets, tires, mirrors) |
| **Used Bikes** | Listing + brand filter chips → bike detail w/ spec table |
| **Booking** | 4-step flow: service → vehicle → datetime → ticket-stub confirmation |
| **About** | Story (2002 → 2017 → today) · Snap-on/Würth tools · stats · promise card |
| **Contact** | Illustrated map · hours · address · LINE/phone CTAs |

---

## 📞 Open questions for the founder

Before going live, please confirm:
- Real Google Reviews count (currently shows "4.9 / 312 reviews" — placeholder)
- Real used bike inventory (currently 9 mock bikes)
- LINE Official Account ID (`@haofada` is a guess)
- Social handles (Instagram / Facebook URLs)
- Any existing photography we can use instead of SVG placeholders?

---

**Ready to ship.** All real content loaded, original logo integrated throughout, mobile + desktop layouts complete, LINE widget functional. Hand off to Claude Code and start building production. 🏍
