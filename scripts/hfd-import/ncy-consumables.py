"""Run in a scratch directory. Cache public pages and stage only domestic fitments."""
import csv
import html
import re
import subprocess
import time
from pathlib import Path

BASE = "https://www.ncy-motor.com.tw/cht/"
groups = {
    "brake-disk":"碟盤", "clutch":"離合器", "clutch-housing":"碗公",
    "clutch-assembly":"離合器總成", "slider":"滑動片", "pulley":"普利盤",
    "drive-face":"飛盤", "valve-oil-seal":"汽門油封", "weight-rollers":"普利珠",
    "brake-shoe":"煞車皮", "air-filter-racing":"空濾", "exhaust-pipe-gasket":"排氣管墊片",
}


def fetch(path):
    file = Path(path)
    if not file.exists():
        time.sleep(.6)
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(subprocess.check_output(["curl","-fsS","--max-time","25",BASE+path]))
    return file.read_text(encoding="utf8")


def text(cell):
    return " ".join(html.unescape(re.sub("<[^>]*>", "", cell)).split())


def models(table, brand, group):
    if group == "air-filter-racing" and "<table" not in table:
        yield from text(table).split("、")
        return
    makes, domestic = {}, {}
    for tr in re.findall("<tr[^>]*>(.*?)</tr>",table,re.S):
        for i,cell in enumerate(re.findall("<td[^>]*>(.*?)</td>",tr,re.S)):
            t = text(cell)
            if "#ffcc00" in cell or t in ("SYM","KYMCO","SUZUKI","HONDA","PGO","YAMAHA","VESPA"):
                makes[i], domestic[i] = t, False
            if "國內車種" in t:
                domestic[i] = True
            if "國外車種" in t:
                domestic[i] = False
            if makes.get(i)==brand and domestic.get(i) and t and "車種" not in t:
                yield t


rows = set()
for path in sorted(set(re.findall(r'href="/cht/((?:sym|suzuki|kymco)-[\w-]+/[\w-]+\.html)"',fetch("sitemap.htm")))):
    make,group = path.split("/")[0].split("-",1)
    if group not in groups:
        continue
    brand = make.upper()
    body = fetch(path)
    title = text(body.split('class="prod_page_title">')[-1].split("</div>")[0])
    body = body.split('class="prod_page_model">')[-1]
    number = text(re.findall("<td[^>]*>(.*?)</td>",body,re.S)[1])
    if not re.fullmatch("[A-Z0-9-]+",number):
        continue  # ranges and truncated numbers are not orderable SKUs
    table = body.split("適用車種：")[-1].split("</table>")[0]
    item = ("NCY "+groups[group]+"（副廠） "+title).replace(",","，").replace('"',"吋")
    for model in models(table,brand,group):
        model = model.strip().replace("MANY ","Many").replace("RACING KING 180","RACING King 180")
        if not model or any(c in model for c in ',<>"') or model=="NSR 150":
            continue
        rows.add((brand,number,item,model,"NCY",BASE+path))
with open("ncy-review.csv","w",encoding="utf8") as out:
    csv.writer(out,lineterminator="\n").writerows(sorted(rows))
print(len(rows),"rows")
