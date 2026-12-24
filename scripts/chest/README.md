# The tool chest, the bench and the machines

Everything in `public/chest`, `public/neon` and `public/tools` is generated. Needs Blender 5, `uv`, Node, and two fonts (OFL, from
Google Fonts): WDXL Lubrifont TC and Barlow Condensed SemiBold. `shapely` and `fonttools` must be importable from
Blender's Python: `uv pip install --target /tmp/pylib shapely fonttools`.

1. `blender -b -P scripts/chest/build.py -- --font WDXLLubrifontTC-Regular.ttf --figures BarlowCondensed-SemiBold.ttf --out /tmp/chest --shapely /tmp/pylib`
   It must print no OVERLAP or OUTSIDE line: those are tools that do not fit their drawer.
2. `sh scripts/chest/pack.sh /tmp/chest` compresses the models and drawer shadows and copies the layout to `src/lib/chest-model.json`.
3. The same command as step 1 with `--row row-wide,row-tall,row-taken-wide,row-taken-tall,row-can-wide,row-can-tall --samples 144`
   renders the close pictures of the cans, from the eye of the live scene. `--row badge` renders the chrome badge. Save them as WebP
   in `public/chest` (quality 80; the cans keep their transparency).
   What stands on the bench is written down twice: `BOXES_*` in `photo.py` and `BOXES` in `src/components/chest/scene.ts`.
   `VIEW` and `ROW` are in `photo.py` and in `src/lib/chest.ts`; `rowPlace()` there gives the numbers for `walk.css`.
4. `blender -b -P scripts/chest/macro.py -- --out /tmp/tools --shapely /tmp/pylib` makes the wrench under two lights, the socket
   and the bolts; `machines.py`, with the same options, the two machines. Save them as WebP in `public/tools`.
5. The neon sign, the telephone and the calendar:
   `blender -b -P scripts/chest/neon.py -- --out /tmp/neon --shapely /tmp/pylib --samples 256` renders them, and the light of each
   group of tubes by itself. The command of step 1 with `--row glow-wide,glow-tall --samples 128` measures what that light does to
   the wall, the bench and the cans. Then
   `uv run --with pillow --with numpy python scripts/chest/light.py /tmp/neon /tmp/chest public/neon`
   turns all of it into the pictures of the page and writes their places to `src/lib/neon.json`. The size and height of the sign
   are in `SIGN` in `photo.py` and `light.py` and in `src/components/chest/neon.css`. `tubes.py` holds the tubes, traced along the
   middle of the strokes of `public/assets/sign.svg`. Render the glow again when something on the bench moves.
6. `node scripts/chest/stills.mjs http://localhost:3000 /tmp/stills` photographs the live scene for the pictures used before it
   loads and wherever it is not shown. Take them again after any change to the model, the light or the camera, or the page will
   jump when the scene appears. Save as WebP: closed-wide 2400x1000, open-wide 1463x1125, tall 1407x1440, but closed-tall 1200x1228 at quality 72, because it is the first picture on a phone
   and every kilobyte delays it.

## What the shapes were taken from

Looked at for proportions and details; nothing was copied out of them except the wordmark. No model numbers appear on the page.

- Wordmark: `public/brand/snap-on.svg`, unaltered from the header of <https://www.snapon.com/EN/> (24 December 2026).
  `public/chest/logo.webp` is the same file as a texture.
- The neon sign: the shop's own sign, `public/assets/sign.svg`. The telephone and the calendar are modelled after no particular make.
- Hand tools: product pages FHL80, QD2R100A, 212FSMY and SOEXM707 on <https://shop.snapon.com>.
- Tyre changer: Snap-on EEWH326 manual, and the tyre changers in the Snap-on Equipment catalogue.
- Motorcycle lift: the scissor lift in the same catalogue. It is sold there under the name Sun, a Snap-on brand, so the
  drawing carries no wordmark.
