"""Stage Taiwan-market NCY pad fitments for review. Never writes to the live catalog."""
import csv
import html
import re
import subprocess
import time
from pathlib import Path

BASE = "https://www.ncy-motor.com.tw/cht/"
CACHE = Path(__file__).resolve().parents[1] / "data/parts-raw/ncy"


def fetch(path):
    if not re.fullmatch(r"[\w/-]+\.html?", path):
        raise ValueError(path)
    local = CACHE / path
    if not local.exists():
        time.sleep(0.6)
        local.parent.mkdir(parents=True, exist_ok=True)
        data = subprocess.check_output(["curl", "-fsS", "--max-time", "20", BASE + path])
        if not data:
            raise ValueError(path)
        local.write_bytes(data)
    return local.read_text(encoding="utf8")


def plain(cell):
    return " ".join(html.unescape(re.sub("<[^>]*>", "", cell)).split())


def parse(brand, path):
    body = fetch(path).split('class="prod_page_model">')[-1]
    number = plain(re.findall("<td[^>]*>(.*?)</td>", body, re.S)[1])
    if not re.fullmatch("[0-9A-Za-z-]+", number):
        return
    table = body.split("適用車種：")[-1].split("</table>")[0]
    # Each column has its own brand and domestic/export sections.
    makes, domestic = {}, {}
    for tr in re.findall("<tr[^>]*>(.*?)</tr>", table, re.S):
        for i, cell in enumerate(re.findall("<td[^>]*>(.*?)</td>", tr, re.S)):
            text = plain(cell)
            if "#ffcc00" in cell or text in ("SYM", "KYMCO", "SUZUKI", "PGO", "YAMAHA", "HONDA"):
                makes[i], domestic[i] = text, False
            if "國內車種" in text:
                domestic[i] = True
            if "國外車種" in text:
                domestic[i] = False
            if makes.get(i) != brand or not domestic.get(i):
                continue
            match = re.fullmatch(r"(.+?)\s*[(（](前|後|前後)[)）]", text)
            if not match or "," in text:
                continue
            model, position = match.groups()
            if model == "NSR 150":  # conflicting manufacturer attribution
                continue
            if model.startswith("MANY "):
                model = model.replace("MANY ", "Many")
            yield brand, number, f"NCY {position}輪來令片（副廠）", model, "NCY", BASE + path


rows = set()
for make in ("sym", "suzuki", "kymco", "yamaha", "pgo", "gogoro"):
    index = fetch(make + "-brake-pads.htm")
    for page in sorted(set(re.findall(r'href="([\w-]+-pages-\d+-0.htm)"', index))):
        index += fetch(page)
    paths = set(re.findall(r'href="/cht/(' + make + r'-brake-pads/[^"]+html)"', index))
    if not paths:
        raise ValueError("No detail pages found for " + make)
    for path in sorted(paths):
        for target in ("SYM", "SUZUKI", "KYMCO"):
            rows.update(parse(target, path))
with (CACHE / "review.csv").open("w", encoding="utf8") as out:
    csv.writer(out, lineterminator="\n").writerows(sorted(rows))
print(len(rows), "candidate fitments", CACHE / "review.csv")
