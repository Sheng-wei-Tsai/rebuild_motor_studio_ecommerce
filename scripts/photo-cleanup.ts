// Finds photo files no article or bike uses. It only reports, unless --delete is given.
//   npx tsx scripts/photo-cleanup.ts                     (files older than 30 days)
//   npx tsx scripts/photo-cleanup.ts --days 60 --delete
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment. Take a look at the list first.
import { sweepPhotos } from "../src/lib/journal/photo-cleanup";

const at = process.argv.indexOf("--days");
const remove = process.argv.includes("--delete");
const mb = (n: number) => `${(n / 1_048_576).toFixed(1)} MB`;

sweepPhotos({ days: at > 0 ? Number(process.argv[at + 1]) : 30, remove }).then(
  (r) => {
    console.log(`${r.files} files, ${mb(r.bytes)}. In use: ${r.inUse}. Unused but recent: ${r.tooNew}.`);
    if (r.unknown.length) console.log(`Not named by this site, left alone:\n  ${r.unknown.join("\n  ")}`);
    console.log(`Unused and old: ${r.orphans.length}, ${mb(r.orphanBytes)}${r.orphans.length ? `\n  ${r.orphans.join("\n  ")}` : ""}`);
    console.log(remove ? `Deleted: ${r.deleted}.` : "Nothing was deleted. Add --delete to remove the last list.");
  },
  (error: Error) => {
    console.error(`Stopped, nothing more was deleted: ${error.message}`);
    process.exitCode = 1;
  },
);
