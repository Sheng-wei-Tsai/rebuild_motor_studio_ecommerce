# Haofada Motor Studio

[Traditional Chinese](https://motor-studio-ecommerce.vercel.app/) · [English](https://motor-studio-ecommerce.vercel.app/en) · [Explore the 3D workshop](https://motor-studio-ecommerce.vercel.app/island)

A bilingual site for a motorcycle workshop in Tianmu, Taipei. A rider who speaks English can [choose a symptom](https://motor-studio-ecommerce.vercel.app/en/check), add their scooter model and show the mechanic a Traditional Chinese note asking for a diagnosis and a quote.

I built it as freelance client work. I was a mechanic at this workshop for three years before I moved into software.

[![English homepage with a miniature three-storey motorcycle workshop in Tianmu](docs/proof/phase11/launch-home1440.webp)](https://motor-studio-ecommerce.vercel.app/en)

## What riders can do

- **Plan a visit.** Choose a service and a preferred time of day. The note stays in the browser. Call the shop to agree on a time. Copying a note does not send it or reserve a slot.
- **Explore the workshop.** Rotate the Three.js model, switch to the mechanic’s bench or inspect the Mini. Keyboard users can rotate with the arrow keys and reset the embedded view with Home. A still image keeps the layout usable without WebGL.
- **Compare scooters.** Browse [new models](https://motor-studio-ecommerce.vercel.app/en/new), check [used inventory](https://motor-studio-ecommerce.vercel.app/en/used-bikes) or review the [selling checklist](https://motor-studio-ecommerce.vercel.app/en/trade?intent=sell).
- **Switch languages.** The calendar link leads to the booking page in the current language. The language switch preserves the selected service without copying free text into the URL.

[Mobile homepage](docs/proof/phase11/launch-home390.webp) · [Visit note on mobile](docs/proof/phase11/launch-phone390.webp) · [Bilingual browser tests](tests/e2e/bilingual.spec.ts)

## Production status · Phase 11

| Area | What is live or still requires setup |
| --- | --- |
| Public site | Traditional Chinese and English pages, guides, directions, service notes and the interactive workshop are live. |
| Appointments | Phone confirmation only. Online intake stays disabled pending owner approval of the privacy notice and operational checks. |
| LINE | Webhook and draft workflows are implemented. Production account connection, permissions and delivery checks are pending. |
| Social publishing | The site links to Facebook. Instagram publishing needs account setup and a supervised first post. |
| Local discovery | [WordPress links, a Google Business Profile draft and a counter QR card](docs/phase10/README.md) are prepared. Confirm placement and search indexing separately. |

## Run locally

The production app uses Next.js, TypeScript and Three.js. Install a Node.js version compatible with the pinned Next.js release, then run the following commands from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Start with the public pages. Use [the environment template](.env.example) for optional services and keep credentials out of Git. Use synthetic records and isolated test databases during development.

## Verify changes

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e -- bilingual.spec.ts booking.spec.ts
npm run test:prod -- headers.spec.ts host.spec.ts signin.spec.ts booking-privacy.spec.ts
```

The browser harness uses Python 3. The production test harness starts temporary local PostgreSQL instances and app servers. Set `PG_BIN` to the PostgreSQL bin directory if detection fails.

## Operations

- [Staff access and incident response](docs/security.md) · [Customer information and consent](docs/service-privacy.md)
- [LINE and Instagram setup](docs/line-journal-setup.md) · [Staff publishing guide](docs/owner-posting-guide.md)
- [Inventory data sources](docs/materials-data-sources.md) · [Local stock tools](docs/hfd-stock.md)

Every pull request and every push to `master` runs the type check, lint, tests and production build in the [verify workflow](.github/workflows/verify.yml). Pushing to `master` also triggers a Vercel production deployment. Vercel waits for `verify` only while it is selected under Deployment Checks in the project settings. Changes under `supabase/migrations/` also trigger the [database migration workflow](.github/workflows/supabase-migrate.yml). Review and approve database changes separately before merging.

The original HTML and JSX files are design prototypes. See the [original design notes](https://github.com/Sheng-wei-Tsai/rebuild_motor_studio_ecommerce/blob/3af82b2de327ffe439021db8dc2e4e4f1b7447bf/README.md) for the earlier layouts and palette.
