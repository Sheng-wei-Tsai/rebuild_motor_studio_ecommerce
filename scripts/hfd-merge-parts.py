"""Append reviewed rows (data/parts-raw/new.csv) to data/hfd-parts.csv.

Append-only: existing bytes are never rewritten, rows already present are skipped.
Series labels live in data/hfd-series.csv, not in the parts file.
"""
import csv
import io
from pathlib import Path

root = Path(__file__).resolve().parents[1]
path = root / "data/hfd-parts.csv"
fields = ["brand", "part_no", "item", "model", "source", "url"]
text = path.read_text(encoding="utf-8-sig")
seen = {tuple(r[f] for f in fields) for r in csv.DictReader(io.StringIO(text))}
new = csv.DictReader((root / "data/parts-raw/new.csv").open(encoding="utf-8"), fieldnames=fields)
buf = io.StringIO()
out = csv.DictWriter(buf, fields, lineterminator="\n")
added = 0
for row in new:
    k = tuple(row[f] for f in fields)
    if k not in seen:
        seen.add(k)
        out.writerow(row)
        added += 1
if not text.endswith("\n"):
    raise SystemExit("parts file must end with a newline")
with path.open("a", encoding="utf-8", newline="") as f:
    f.write(buf.getvalue())
print("added", added, "total", len(seen))
