import csv
import sqlite3
import tempfile
import unittest
from pathlib import Path

from hfd_stock import ROOT, Stock, StockError

REF = "YAMAHA:2JS-E7641-10"
MODEL = "NXC125SA B2J3"


class StockTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "test.sqlite"
        Stock.init(path, "owner", "123456")
        self.stock = Stock(path)
        self.addCleanup(self.stock.db.close)
        self.owner = self.stock.login("owner", "123456")
        self.owner.add_user("tech", "tech", "654321")
        self.tech = self.stock.login("tech", "654321")

    def test_buy(self):
        import hfd_buy as buy
        with self.assertRaises(StockError):
            buy.overview(self.tech, [])
        def overview():
            return buy.overview(self.owner, self.owner.stock())
        def save(action, key, **args):
            return buy.save(self.owner, action, REF, MODEL, key, **args)
        save("rule", "rule1", minimum=2, target=6)
        self.assertEqual(overview()["low"][0]["need"], 6)
        self.owner.receive(REF, MODEL, 2, "90", "A", "PO", "receipt")
        save("quote", "q", supplier="A", unit_cost="85")
        self.assertTrue(save("quote", "q", supplier="A", unit_cost="85")["duplicate"])
        self.assertEqual(overview()["prices"][REF][0]["price"], 8500)
        self.assertEqual(overview()["low"][0]["need"], 4)
        self.owner.receive(REF, MODEL, 4, "80", "A", "PO2", "receipt2")
        self.assertFalse(overview()["low"])
        self.assertEqual(overview()["prices"][REF][0]["price"], 8000)
        # Pre-sequence quotes must not break owner login or supersede a receipt.
        self.stock.db.execute("UPDATE meta SET value=json_remove(value,'$.after') WHERE key='purchase:q'")
        self.assertEqual(overview()["prices"][REF][0]["price"], 8000)

    def test_all_series_roundtrip(self):
        seen = set()
        with (ROOT / "data/hfd-series.csv").open(encoding="utf-8-sig") as f:
            for i, row in enumerate(csv.DictReader(f)):
                brand, model, wo = row["brand"], row["model"], str(i)
                seen.add(row["series"])
                ref = ":".join(next(iter(self.stock.catalog.find(model=model))))
                self.owner.receive(ref, model, 1, "10.50", "test", wo, "r"+wo)
                self.owner.open_wo(wo, brand, model, "o"+wo)
                self.tech.issue(wo, ref, 1, "i"+wo)
                self.tech.return_part(wo, ref, 1, "t"+wo)
                self.owner.close_wo(wo, "c"+wo)
        self.assertEqual(seen, {"GP","Many","雷霆","活力","迪爵","Jog","勁戰"})
        self.assertEqual(self.owner.audit(), [])
        self.assertFalse(self.tech.work_orders())

    def test_cost_and_replay(self):
        args = (REF, MODEL, 2, "10.01", "test", "P1", "r")
        self.owner.receive(*args)
        self.assertTrue(self.owner.receive(*args)["duplicate"])
        with self.assertRaises(StockError):
            self.owner.receive(REF, MODEL, 1, "10", "test", "P2", "r")
        self.owner.receive(REF, MODEL, 1, "10.00", "test", "P2", "r2")
        self.owner.open_wo("W", "YAMAHA", MODEL, "o")
        self.tech.issue("W", REF, 3, "i")
        self.tech.return_part("W", REF, 1, "t1")
        self.tech.return_part("W", REF, 2, "t2")
        self.assertEqual(self.owner.stock()[0]["value"], "30.02")
        self.owner.count(REF, 2, "盤差", "c")
        self.assertEqual(self.owner.stock()[0]["value"], "20.01")
        self.assertEqual(self.owner.audit(), [])
        self.assertNotIn("value", self.tech.stock()[0])
        self.assertEqual(len(self.tech.ledger()), 3)
        self.assertNotIn("cost_cents", self.tech.ledger()[0])

    def test_refusals_are_atomic(self):
        self.owner.receive(REF, MODEL, 1, "20", "test", "P1", "r")
        self.owner.open_wo("W", "YAMAHA", MODEL, "o")
        self.owner.open_wo("X", "SYM", "全新迪爵 FU12T4", "x")
        for fn, args in [
            (self.tech.issue, ("X", REF, 1, "i")),
            (self.owner.issue, ("X", REF, 1, "i", " ")),
            (self.tech.issue, ("X", REF, 1, "i", "override")),
            (self.tech.issue, ("W", REF, 2, "i")),
            (self.tech.return_part, ("W", REF, 1, "t")),
            (self.tech.count, (REF, 0, "盤差", "c")),
            (self.owner.count, (REF, True, "盤差", "c")),
            (self.owner.receive, (REF, MODEL, 1, "NaN", "test", "P2", "r2")),
        ]:
            with self.subTest(args=args), self.assertRaises(StockError):
                fn(*args)
        self.assertEqual(len(self.owner.ledger()), 3)
        self.assertEqual(self.owner.stock()[0]["on_hand"], 1)
        self.owner.close_wo("W", "c")
        with self.assertRaises(StockError):
            self.tech.issue("W", REF, 1, "i")
        with self.assertRaises(sqlite3.IntegrityError):
            self.stock.db.execute("DELETE FROM ledger")


if __name__ == "__main__":
    unittest.main()
