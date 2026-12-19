"""Extract common service parts from staged Yamaha Taiwan parts catalogs.

Usage: python3 scripts/hfd-extract-yamaha.py CODE [CODE ...]   (PDFs in data/parts-raw/CODE.pdf)
Prints CSV rows (brand,part_no,item,model,source,url,series) for review; --all prints every part.
Only rows read from the official PDF text are emitted. The page number is the PDF page.
"""
import csv
import re
import subprocess
import sys
from pathlib import Path

raw = Path(__file__).resolve().parents[1] / "data/parts-raw"
# Names as printed in Yamaha Taiwan catalogs for routine wear / service items.
SERVICE = {
    "皮帶", "火星塞", "空氣濾清器單元", "空氣濾清網", "過濾網", "滾珠組", "滾珠", "滑件",
    "主滑動槽輪整體", "離合器牽轉具總成", "離合器殼整體", "前剎車片組", "剎車片組", "剎車塊組",
    "剎車圓盤", "後剎車圓盤", "輪胎", "蓄電池總成", "排油塞", "前燈泡", "方向燈燈泡",
    "保險絲", "保險絲(10A)", "油標塞",
}
# Same name, different job: append the catalog figure title (e.g. oil strainer vs air element).
CONTEXT = {"過濾網", "排油塞", "輪胎", "剎車圓盤", "剎車塊組", "保險絲"}
ROW = re.compile(r"^\s*\*?\d+\s+([0-9A-Z]{3}[–-][0-9A-Z]{5}[–-][0-9A-Z]{2}(?:[–-][0-9A-Z]{2})?|"
                 r"\d{5}[–-]\d{5}(?:[–-]\d{2})?)\s+(\S+)\s+\d+")


def rows(code, everything=False):
    text = subprocess.run(["pdftotext", "-layout", str(raw / f"{code}.pdf"), "-"],
                          capture_output=True, text=True, check=True).stdout
    pages = text.split("\f")
    cover = re.search(r"([A-Z0-9-]+)\s*\(\s*" + code + r"\s*\)\s*TAIWAN", pages[0])
    model = f"{cover[1]} {code}"
    seen = set()
    for number, page in enumerate(pages, 1):
        fig = re.search(r"FIG\. ?\d+\s+(\S+(?: \d)?)", page)
        for line in page.splitlines():
            m = ROW.match(line)
            if not m:
                continue
            part, name = m[1].replace("–", "-"), m[2]
            if not everything and name.lstrip(".") not in SERVICE:
                continue
            key = (part, name, number)
            if key in seen:
                continue
            seen.add(key)
            item = name.lstrip(".")
            if item in CONTEXT and fig:
                item += "（" + fig[1] + "）"
            yield {"brand": "YAMAHA", "part_no": part, "item": item, "model": model,
                   "source": "台灣山葉",
                   "url": f"https://www.yamaha-motor.com.tw/OfficalPartsWeb/PDF/{code}.pdf#page={number}"}


if __name__ == "__main__":
    everything = "--all" in sys.argv
    out = csv.DictWriter(sys.stdout, ["brand", "part_no", "item", "model", "source", "url"])
    for code in [a for a in sys.argv[1:] if not a.startswith("--")]:
        for row in rows(code, everything):
            out.writerow(row)
