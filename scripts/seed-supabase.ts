/**
 * Seeds the Supabase database with parts data.
 *
 * Two modes:
 *   --from-memory   Seed from the in-app materialParts seed data (fast, uses current src/lib/materials-data.ts)
 *   --from-files    Seed from data/parts-normalized/*.json (use after scraping + review)
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-supabase.ts --from-memory
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-supabase.ts --from-files
 *
 * Safe to re-run — uses upsert (INSERT ... ON CONFLICT DO UPDATE).
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";

// tsx resolves tsconfig.json paths, so @/* works here
import { materialParts, materialMovements } from "@/lib/materials-data";
import { partToInsertRows } from "@/lib/supabase";
import type { MaterialPart } from "@/types/materials";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars.");
  console.error("Export them before running this script.");
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_KEY);

async function upsertParts(parts: MaterialPart[]): Promise<void> {
  console.log(`Upserting ${parts.length} parts...`);
  let inserted = 0;
  let failed = 0;

  for (const part of parts) {
    const { partRow, fitmentRows } = partToInsertRows(part);

    const { error: partErr } = await db
      .from("material_parts")
      .upsert(partRow, { onConflict: "id" });

    if (partErr) {
      console.error(`  ✗ part ${part.id} (${part.sku}): ${partErr.message}`);
      failed++;
      continue;
    }

    if (fitmentRows.length) {
      // Delete existing fitments for this part, then re-insert
      await db.from("material_fitments").delete().eq("material_id", part.id);
      const { error: fitErr } = await db.from("material_fitments").insert(fitmentRows);
      if (fitErr) {
        console.error(`  ✗ fitments for ${part.id}: ${fitErr.message}`);
      }
    }

    inserted++;
    process.stdout.write(`  ✓ ${part.sku} — ${part.nameCn}\n`);
  }

  console.log(`\nParts: ${inserted} upserted, ${failed} failed`);
}

async function upsertMovements(): Promise<void> {
  if (!materialMovements.length) return;
  console.log(`\nUpserting ${materialMovements.length} movements...`);

  const rows = materialMovements.map((m) => ({
    id: m.id,
    material_id: m.materialId,
    type: m.type,
    quantity: m.quantity,
    happened_at: m.happenedAt,
    unit_price_twd: m.unitPriceTwd,
    service_order_id: m.serviceOrderId ?? null,
    note: m.note ?? null,
  }));

  const { error } = await db
    .from("material_movements")
    .upsert(rows, { onConflict: "id" });

  if (error) {
    console.error(`  ✗ movements: ${error.message}`);
  } else {
    console.log(`  ✓ ${rows.length} movements upserted`);
  }
}

async function seedFromMemory(): Promise<void> {
  console.log("Mode: seed from in-memory materialParts (src/lib/materials-data.ts)\n");
  await upsertParts(materialParts);
  await upsertMovements();
}

async function seedFromFiles(): Promise<void> {
  const dir = join(process.cwd(), "data/parts-normalized");
  if (!existsSync(dir)) {
    console.error("data/parts-normalized/ not found. Run transform-to-schema.ts first.");
    process.exit(1);
  }

  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  if (!files.length) {
    console.error("No JSON files in data/parts-normalized/");
    process.exit(1);
  }

  console.log(`Mode: seed from files (${files.length} files)\n`);

  for (const file of files) {
    const raw = JSON.parse(readFileSync(join(dir, file), "utf-8")) as MaterialPart[];
    console.log(`\n── ${file} (${raw.length} parts)`);
    await upsertParts(raw);
  }
}

async function main() {
  const mode = process.argv.includes("--from-files") ? "files" : "memory";

  console.log(`Seeding Supabase at ${SUPABASE_URL}\n`);

  if (mode === "files") {
    await seedFromFiles();
  } else {
    await seedFromMemory();
  }

  console.log("\nSeed complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
