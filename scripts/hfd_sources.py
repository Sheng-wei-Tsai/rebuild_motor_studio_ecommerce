"""The five Taiwan manufacturer labels this shop accepts, and the check every import must pass.

One list for the catalog build, the merge script and the stock ledger. A row from any other
label or website is refused, never skipped, so a bad import cannot pass unnoticed.
"""
import csv
import re
from pathlib import Path
from urllib.parse import urlsplit

FIELDS = ["brand", "part_no", "item", "model", "source", "url"]
SERIES = ["GP", "迪爵", "活力", "勁戰", "Jog", "Many", "雷霆"]

# label: (brand, the maker's own Taiwan website, what one of its addresses looks like)
SOURCES = {
    "台灣山葉": ("YAMAHA", "www.yamaha-motor.com.tw", r"/OfficalPartsWeb/PDF/[A-Z0-9]+\.pdf#page=\d+"),
    "三陽原廠": ("SYM", "tw.sym-global.com", r"/storage/system/product/[^?#]+\.pdf#page=\d+"),
    "光陽原廠": ("KYMCO", "www.kymco.com.tw", r"/(?:static/loveCar|public/accerssie)/oil/"),
    "光陽手冊": ("KYMCO", "www.kymco.com.tw", r"/storage/app/(?:uploads/public|media/_manuals)/[^?#]+\.pdf#page=\d+"),
    "台鈴原廠": ("SUZUKI", "www.suzukimotor.com.tw", r"/images/download/manual/[^?#]+\.pdf#page=\d+"),
}
HOSTS = {host for _, host, _ in SOURCES.values()}


def official(url):
    """https on a manufacturer's own Taiwan host; the exact host, not a look-alike."""
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc in HOSTS


def check_parts(rows):
    for row in rows:
        if list(row) != FIELDS or not all(isinstance(v, str) and v for v in row.values()):
            raise ValueError(("六個欄位都要有內容", row))
        if any(c in v for v in row.values() for c in ',"\r\n'):
            raise ValueError(("欄位不可含逗號、雙引號或換行", row))
        if row["source"] not in SOURCES:
            raise ValueError(("來源不在五個原廠標籤內", row))
        brand, host, path = SOURCES[row["source"]]
        if not official(row["url"]) or not re.fullmatch(re.escape("https://" + host) + path, row["url"]):
            raise ValueError(("網址不是這個原廠的台灣官網", row))
        if row["brand"] != brand:
            raise ValueError(("品牌與來源不符", row))
        if "海外" in "".join(row.values()):
            raise ValueError(("不收海外資料", row))
        if not re.fullmatch(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*", row["part_no"]):
            raise ValueError(("料號格式錯誤", row))
        if row["source"] == "台灣山葉" and "/" + row["model"].split()[-1] + ".pdf#" not in row["url"]:
            raise ValueError(("型式代碼與零件手冊不符", row))
    return rows


def check_series(series_rows, rows):
    """Series labels may only point at models the parts file still has, with an official page as evidence."""
    models, seen = {(r["brand"], r["model"]) for r in rows}, {}
    for s in series_rows:
        key = s["brand"], s["model"]
        if not official(s["evidence_url"]):
            raise ValueError(("車系依據不是原廠網址", s))
        if s["series"] not in SERIES or key not in models or not s["basis"]:
            raise ValueError(("車系對照沒有對應的車型", s))
        if key in seen:
            raise ValueError(("車型重複對照", s))
        seen[key] = s["series"]
    return seen


def check_gaps(gaps, covered):
    for g in gaps:
        links = [u.strip() for u in g["checked"].split(";")]
        if g["series"] not in SERIES or g["status"] not in ("缺口", "部分") or not g["reason"] or not all(map(official, links)):
            raise ValueError(("缺口紀錄錯誤", g))
    for name in SERIES:
        listed = {g["status"] for g in gaps if g["series"] == name}
        if name not in covered and not listed:
            raise ValueError(("車系沒有資料也沒有列為缺口", name))
        if name not in covered and "部分" in listed:
            raise ValueError(("沒有資料的車系不能寫部分", name))


def read(path):
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def read_parts(path):
    """The parts file, or a refusal naming the first row that is not from a manufacturer."""
    return check_parts(read(path))
