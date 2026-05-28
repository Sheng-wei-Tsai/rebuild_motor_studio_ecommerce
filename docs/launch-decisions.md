# Launch Decisions

This project has been migrated from the static prototype into a tested Next.js app. The app can run and deploy, but these decisions are still needed before public launch.

## Content

| Decision | Current value | Needed from you |
| --- | --- | --- |
| Founding story | 2002 training at 坤鴻機車行, 2017 founding | Confirm if this is correct. The old prototype also said 1985 / 30 years. |
| LINE Official Account | `@haofada` | Confirm the real LINE ID and provide Messaging API credentials if chatbot automation is needed. |
| Used bike inventory | 9 prototype bikes | Provide real stock, prices, mileage, photos, and sold/available status. |
| Social links | Hidden | Provide Instagram/Facebook URLs if they should appear. |
| Reviews | Not shown | Provide real Google review rating/count if you want review stats. |
| Service prices | Migrated prototype prices | Confirm each listed price and duration. |

## Product And Booking

| Decision | Recommendation |
| --- | --- |
| Booking storage | Start with a simple database table on Vercel Postgres or Supabase. |
| Notifications | Send booking/contact notifications to email first; add LINE push after official credentials are ready. |
| Shop behavior | Keep as inquiry cart until inventory and payment flow are confirmed. |
| Materials inventory | Use Supabase/Postgres before real use. Current admin is a tested seed/in-memory prototype. |
| OEM material data | Verify each part number from catalog/frame number before marking as `verified-oem`. |
| CMS | Use Sanity, Strapi, or Supabase admin for used bikes if the shop will update inventory often. |
| Maps | Current app links to Google Maps by coordinates. Use an embedded map only if you want it visible on-page. |

## Deployment

1. Create a Vercel project from this GitHub repo.
2. Set `NEXT_PUBLIC_SITE_URL` to the production domain.
3. Run Vercel build with `npm run build`.
4. After deployment, run a smoke test on `/`, `/booking`, `/used-bikes`, and `/contact`.
