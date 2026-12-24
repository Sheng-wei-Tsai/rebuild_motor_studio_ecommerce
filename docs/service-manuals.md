# 原廠手冊查詢 (technician service library)

`/admin/manuals` answers one question at the lift: *what does the factory say for this exact bike, and where is it written?*
Same login as `/admin/journal`. Not linked from public pages, not indexed.

## Rules

1. **A value needs an official source, a page or section, an exact model with its codes and years, and a check date.** Without all of them it is not stored, and the page shows 「原廠資料待補」. `tests/unit/manuals-data.test.ts` rejects anything else.
2. **Never copy a value from one model, displacement or year to another.** Never guess. Brakes, tyres and torque are always marked as safety items, and the page asks the technician to open the factory page first.
3. **Factory service manuals are copyrighted.** No download, copy, scan or upload. We keep links, titles, editions and single facts in our own words. No login, licence screen or paywall is bypassed.
4. **ECU steps only where a public official document gives them.** Otherwise the page names the factory tool and who to ask.
5. **The system never changes a technical value.** It flags; a named technician decides; a person edits the data files and commits.
6. When a manual contradicts itself, both readings are shown with their pages (`conflicts.json`) and neither is chosen.

## Where things are

| What | Where |
|---|---|
| Models, sources, facts, fault codes, brands | `data/manuals/*.json` |
| How each fact is found again in its document | `data/manuals/proofs.json` |
| Types and rules | `src/lib/manuals/types.ts`, `validate.ts` |
| Search, reference line, source check, storage | `src/lib/manuals/search.ts`, `ref.ts`, `check.ts`, `store.ts` |
| Page and API | `src/app/admin/manuals/`, `src/app/api/admin/manuals/` |
| Scheduled check | `src/app/api/cron/manual-sources/` |
| Shop manuals, check results, confirmations | `supabase/migrations/007_service_manuals.sql` |

If the database is down or not set up, every official value still opens. Only the shop's own list and the change flags are missing, and the page says so.

## Changing or adding a value

1. Open the official document. Read the value on its page (`page` counts PDF pages, which often differs from the number printed on the paper), and check the model code printed in that document.
2. Edit `facts.json`: `source`, `page`, `range` (model, codes, years as the factory states them), `value`, `checkedOn`. If the factory gives no years, `range.years` says so and names the edition.
3. Add its proof in `proofs.json`: `text` fragments that appear on that page, or `eye` when the page has no usable text (then the file's fingerprint is kept instead).
4. `npx tsx scripts/manuals/verify.ts` opens every document again and checks every fact, fault code and conflict. It takes a few minutes and needs `pdftotext`. With `--write` it also records fingerprints and today's date, and only when nothing is wrong. It never writes a value.
5. `npx vitest run tests/unit/manuals-*.test.ts`, then commit. The diff is the review.

An `eye` fact is checked by proving that the page or file is the same one a person read. If it changed, read it again.

## Keeping current

`GET /api/cron/manual-sources` with `Authorization: Bearer $CRON_SECRET`. The `vercel.json` line:

```json
{ "path": "/api/cron/manual-sources", "schedule": "30 19 * * *" }
```

(03:30 in Taipei.) Each run lasts up to 40 seconds and takes up to 30 sources per site, longest unchecked first. The biggest site (山葉, 87 files) comes round in about three days, the others sooner.

- It reads `robots.txt` first and obeys it, asks one page at a time per site with a second between, and calls itself `manual-source-check`. The shop is not named.
- It compares ETag, Last-Modified and size. If those moved, or are not sent, it compares the content. Pages are compared by their document links or recall titles only, so a new banner is not a change.
- Changed or dead: 「原廠來源有變動，請技師核對」 on the start page and on each bike that uses the document. Temporary failures are not called changes.
- The technician opens the document, types their name and chooses:
  - **數值仍正確**: the flag clears; name and date are kept.
  - **數值要更新**: the numbers from that document are hidden, with a note to use the factory page, until the data files have been checked again on a later date.
- If the document changes again while someone is reading, the confirmation is refused and they are asked to look again.

Eight sources are not watched automatically: the site refuses automated reading, wants a licence click or a login, or the page holds no service value. Each entry says why; look at them by hand.

## The shop's own manuals

「登記一本手冊」 records title, edition, and where the book is or a private `https` link. No file upload. The link is stored in the database, shown only after login, and never goes into a copied reference.

## Reference line for the journal

「複製到日誌」 copies one line: `參考手冊：title｜url`. `parseManualRefLine()` in `src/lib/manuals/ref.ts` turns it back into `manualRef { title, url? }`.

## Sources left out on purpose

- **Service-manual PDFs that open without login on SYM's Japanese importer site** (`sym-jp.com/source/contact/svpdf/`). They are marked for dealers. That they can be opened does not make them ours to use.
- **Honda owner's manuals** (`hondamotopub.com/HTW`): public, but behind a licence that has to be accepted first. Nothing was accepted on the shop's behalf, so Honda has links and no values.
- **Piaggio RMI**: paid, for independent workshops. Not subscribed.
- Scan sites, forums, shops and videos.

## Factory computer systems

What each brand's tool is called, who may have it and whom to ask is in `brands.json`, each with its evidence. No manufacturer's Taiwan site says that an independent shop can buy the tool. The Ministry of Environment's OBD rule (附錄三 第十一節, source `gov-obd-rule`) is worth citing when asking.

Only Yamaha publishes fault-code tables. They say what to inspect, not how. The same code can mean different things on different models, so a code is always shown with its model.
