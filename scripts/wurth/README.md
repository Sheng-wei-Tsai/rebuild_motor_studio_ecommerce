# The Würth cans

Everything in `public/wurth` except `logo.svg` is generated. Needs Blender 5 and macOS (the labels use Futura and PingFang).

1. `node scripts/wurth/labels.mjs /tmp/wurth/labels` draws the five labels, 4084 px wide.
2. `blender -b -P scripts/wurth/build.py -- --labels /tmp/wurth/labels --out /tmp/wurth` writes `can-raw.glb`, `row.png` and
   `held.png`. `--only glb|row|held` makes one of them. `can(n, (x, y, 0))` in the same file can be imported by other scenes.
3. For the live scene, build `can-raw.glb` from labels scaled to 1024 px, then run `@gltf-transform/cli`: `dedup`, `webp --quality 82`,
   `meshopt --level high`. Nodes are `can-1` to `can-5`, each with a `-body` and a `-cap`; 1 unit = 10 cm, base at y=0, label facing +z.
4. `row.webp` is 1650 px wide, `held.webp` 520 px.

## What is real and what is drawn

- **Logo:** the emblem and word mark are the unchanged vector paths from Würth's own site,
  <https://www.wuerth-industrie.com/web/media/system/layout_wl2bootstrap/bootstrap_system_images/svg_logos/logo_wis.svg>
  (24 Dec 2026), without the subsidiary's extra words "INDUSTRY SERVICE". Do not recolour or stretch it.
- **Label layout, colours, caps:** drawn after the cans in Würth's product photographs on
  <https://www.wuerth-industrie.com/web/en/wuerthindustrie/cteile_management/gefahrstoffmanagement/mehrwegsysteme_chemie/mehrwegsysteme.php>
  and the pictures `chemischtechnischeprodukte` and `kanban-chemie-artikel` on the same site. The use pictures are our own drawings and
  the small print is only grey bars. No official can artwork was available, so the page must call the cans an illustration.
- **Products:** all five exist. The shops block automated reading, so names and sizes come from the search index of these official pages.

| can | name | official source |
| --- | --- | --- |
| 1 | HHS 2000 黏性潤滑劑, 500 ml, art. 0893 106 | eshop.wuerth.de/…/0893106.sku, eshop.wurth.com.tw 「黏性潤滑劑，HHS 2000」 |
| 2 | Brake Cleaner 煞車清潔劑, 500 ml, art. 0890 108 7 | eshop.wuerth.de/…/08901087.sku, eshop.wurth.com.tw 「煞車清潔劑」 |
| 3 | Carburettor Cleaner 化油器清潔劑, 500 ml | Würth Taiwan 機車部綜合目錄, eshop.wurth.com.tw 「化油器與節氣門清潔劑」 |
| 4 | Rost Off Plus 特級除鏽劑, 400 ml, art. 0890 200 004 | Würth Taiwan catalogues, wurthusa.com/…/0890200004 |
| 5 | HHS Lube, 500 ml, art. 0893 106 5 | eshop.wuerth-ag.ch/…/08931065.sku; Würth Taiwan lists the spray grease for gears and chains |
