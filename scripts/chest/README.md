# The tool chest model

Everything in `public/chest` and `public/tools` is generated. Needs Blender 5, `uv`, Node, and the font
WDXL Lubrifont TC (OFL, from Google Fonts). `shapely` must be importable from Blender's Python:
`uv pip install --target /tmp/pylib shapely`.

1. `blender -b -P scripts/chest/build.py -- --font WDXLLubrifontTC-Regular.ttf --out /tmp/chest --shapely /tmp/pylib --blend /tmp/chest/chest.blend`
   It must print no OVERLAP or OUTSIDE line: those are tools that do not fit their drawer.
2. Copy `/tmp/chest/chest.json` to `src/lib/chest-model.json`.
3. Compress each `.glb` with `@gltf-transform/cli`: `weld`, `simplify --ratio 0 --error 0.0006`, `meshopt --level high`.
4. Save each `shade-*.png` as WebP, 870 px wide.
5. `macro.py` makes the wrench, socket and bolt in `public/tools` (WebP, 200, 760 and 580 px wide).
6. `closed-*.webp` and `open-*.webp` are pictures of the live scene, used before it loads and wherever it is not
   shown. Take them again after any change to the model, the light or the camera, or the page will jump when the
   scene appears: closed at 1920x800, open drawers at 1456x900 cropped to the left 1170 px, phone layout at 774x860.
