"""The catalog holds manufacturer rows only, and nothing else can be imported."""
import collections
import csv
import hashlib
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from hfd_sources import FIELDS, HOSTS, SOURCES, check_gaps, check_parts, check_series, read, read_parts
from hfd_stock import CATALOG, ROOT, Catalog, StockError

GOOD = dict(zip(FIELDS, ["KYMCO", "LR7D", "NGK 火星塞（手冊指定）", "GP125 SJ25ZA", "光陽手冊",
                         "https://www.kymco.com.tw/storage/app/uploads/public/65e/168/73c/65e16873cd779687227662.pdf#page=56"]))
# Each of these must stop an import.
BAD = {
    "aftermarket label": dict(source="NCY"),
    "dealer label": dict(source="Webike", url="https://exp.webike.tw/sd/t01038223"),
    "approved label, aftermarket website": dict(url="https://www.ncy-motor.com.tw/cht/kymco-brake-pads/x.html"),
    "approved label, dealer website": dict(url="https://exp.webike.tw/sd/t01038223"),
    "look-alike host": dict(url=GOOD["url"].replace("www.kymco.com.tw", "www.kymco.com.tw.example.org")),
    "maker's name in the path only": dict(url="https://example.org/www.kymco.com.tw/storage/app/uploads/public/a.pdf#page=1"),
    "login in the address": dict(url=GOOD["url"].replace("https://", "https://www.kymco.com.tw@example.org/")),
    "not https": dict(url=GOOD["url"].replace("https", "http")),
    "another maker's website": dict(url="https://tw.sym-global.com/storage/system/product/a.pdf#page=1"),
    "no page": dict(url=GOOD["url"].split("#")[0]),
    "wrong brand": dict(brand="SYM"),
    "overseas": dict(model="GP125 海外版"),
    "comma": dict(item="火星塞,一支"),
    "empty": dict(item=""),
    "no label": dict(source=""),
}


class SourcesTest(unittest.TestCase):
    def test_catalog_is_manufacturer_only_and_unchanged(self):
        rows = read_parts(CATALOG)
        self.assertEqual(collections.Counter(r["source"] for r in rows),
                         {"台灣山葉": 4119, "三陽原廠": 109, "光陽原廠": 117, "光陽手冊": 163, "台鈴原廠": 80})
        self.assertEqual(len({(r["brand"], r["part_no"]) for r in rows}), 1378)
        self.assertEqual({r["url"].split("/")[2] for r in rows}, HOSTS)
        # The 4,588 rows as they were before NCY and Webike were taken out (master b4e8867).
        # A reviewed import changes this on purpose; then update the numbers here too.
        self.assertEqual(hashlib.sha256(CATALOG.read_bytes()).hexdigest(),
                         "3514ee634feb94dc3599e30b60765d1938723c97e15468a02bd52b8f2f837b4d")

    def test_series_and_gaps_stand_on_manufacturer_pages(self):
        rows = read_parts(CATALOG)
        series = read(ROOT / "data/hfd-series.csv")
        gaps = read(ROOT / "data/hfd-parts-gaps.csv")
        covered = check_series(series, rows)
        check_gaps(gaps, set(covered.values()))
        for change in (dict(model="活力 150"), dict(evidence_url="https://exp.webike.tw/sd/t00872948"), dict(series="其他")):
            with self.subTest(change), self.assertRaises(ValueError):
                check_series([series[0] | change], rows)
        with self.assertRaises(ValueError):
            check_gaps([gaps[0] | dict(checked=gaps[0]["checked"] + " ; https://exp.webike.tw/")], set(covered.values()))
        with self.assertRaises(ValueError):
            check_gaps(gaps[1:], set(covered.values()) - {gaps[0]["series"]})

    def test_every_other_source_is_refused(self):
        self.assertEqual(check_parts([GOOD]), [GOOD])
        self.assertEqual(len(SOURCES), 5)
        for name, change in BAD.items():
            with self.subTest(name), self.assertRaises(ValueError):
                check_parts([GOOD, GOOD | change])

    def test_import_is_all_or_nothing(self):
        with tempfile.TemporaryDirectory() as temp:
            parts, new = Path(temp) / "parts.csv", Path(temp) / "new.csv"
            before = CATALOG.read_bytes()
            parts.write_bytes(before)

            def run(*rows):
                with new.open("w", encoding="utf-8", newline="") as f:
                    csv.DictWriter(f, FIELDS, lineterminator="\n").writerows(rows)
                return subprocess.run([sys.executable, str(ROOT / "scripts/hfd-merge-parts.py"), str(new), str(parts)],
                                      capture_output=True, text=True)

            fresh = GOOD | dict(part_no="TEST-1")
            for change in BAD.values():
                self.assertNotEqual(run(fresh, GOOD | change).returncode, 0)
                self.assertEqual(parts.read_bytes(), before)
            self.assertEqual(run(fresh, GOOD).returncode, 0)
            self.assertEqual(parts.read_bytes(), before + (",".join(fresh.values()) + "\n").encode())

    def test_ledger_refuses_a_tampered_catalog(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "parts.csv"
            with path.open("w", encoding="utf-8", newline="") as f:
                out = csv.DictWriter(f, FIELDS)
                out.writeheader()
                out.writerow(GOOD | BAD["aftermarket label"])
            with self.assertRaises(StockError):
                Catalog(path)


if __name__ == "__main__":
    unittest.main()
