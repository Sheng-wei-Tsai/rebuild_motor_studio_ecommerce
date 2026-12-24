import brands from "../../../data/manuals/brands.json";
import conflicts from "../../../data/manuals/conflicts.json";
import facts from "../../../data/manuals/facts.json";
import faults from "../../../data/manuals/fault-codes.json";
import models from "../../../data/manuals/models.json";
import sources from "../../../data/manuals/sources.json";
import type { Library } from "./types";

// tests/unit/manuals-data.test.ts runs validateLibrary() on this, so the cast is checked there.
export const library = { brands, models, sources, facts, conflicts, faults } as unknown as Library;
