"""Copy downloaded Yamaha Taiwan catalog PDFs into data/parts-raw/<code>.pdf by reading the cover.

Usage: python3 scripts/hfd-stage-pdfs.py <pdf> [<pdf> ...]
The model code is taken from the PDF cover text, never from the file name.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

raw = Path(__file__).resolve().parents[1] / "data/parts-raw"
raw.mkdir(parents=True, exist_ok=True)
for name in sys.argv[1:]:
    cover = subprocess.run(["pdftotext", "-l", "1", "-layout", name, "-"],
                           capture_output=True, text=True, check=True).stdout
    match = re.search(r"([A-Z0-9-]+)\s*\(\s*([0-9A-Z]{4})\s*\)\s*TAIWAN", cover)
    if not match:
        print("skip (no cover code):", name)
        continue
    shutil.copyfile(name, raw / f"{match[2]}.pdf")
    print(match[2], match[1])
