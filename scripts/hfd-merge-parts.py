"""Append reviewed rows (data/parts-raw/new.csv) to data/hfd-parts.csv.

Usage: python3 scripts/hfd-merge-parts.py [new.csv] [parts.csv]

Append-only: existing bytes are never rewritten, rows already present are skipped.
Every new row must come from one of the five manufacturer labels in hfd_sources.py.
One bad row stops the whole import and nothing is written.
Series labels live in data/hfd-series.csv, not in the parts file.
"""
import csv
import io
import sys
from pathlib import Path

from hfd_sources import FIELDS, check_parts, read_parts

root = Path(__file__).resolve().parents[1]


def merge(new_path, path):
    seen = {tuple(r.values()) for r in read_parts(path)}
    if not path.read_bytes().endswith(b"\n"):
        raise ValueError("parts file must end with a newline")
    with new_path.open(encoding="utf-8-sig", newline="") as f:
        new = check_parts(list(csv.DictReader(f, fieldnames=FIELDS)))
    buf = io.StringIO()
    out = csv.DictWriter(buf, FIELDS, lineterminator="\n")
    added = 0
    for row in new:
        key = tuple(row.values())
        if key not in seen:
            seen.add(key)
            out.writerow(row)
            added += 1
    with path.open("a", encoding="utf-8", newline="") as f:
        f.write(buf.getvalue())
    return added, len(seen)


if __name__ == "__main__":
    args = [Path(a) for a in sys.argv[1:]]
    new_path = args[0] if args else root / "data/parts-raw/new.csv"
    path = args[1] if len(args) > 1 else root / "data/hfd-parts.csv"
    try:
        print("added {} total {}".format(*merge(new_path, path)))
    except (ValueError, OSError) as error:
        raise SystemExit(f"沒有匯入：{error}")
