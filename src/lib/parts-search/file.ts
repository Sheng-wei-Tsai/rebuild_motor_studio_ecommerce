import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Pack } from "./pack";

/** Server only. The browser gets this from /api/admin/quote or in the stock page. */
export const readPack = async () => JSON.parse(await readFile(path.join(process.cwd(), "data", "hfd-parts-index.json"), "utf8")) as Pack;
