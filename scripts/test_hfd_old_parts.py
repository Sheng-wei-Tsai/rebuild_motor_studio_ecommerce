"""A ledger from before the manufacturer-only rule: readable, countable, sellable, never bought again."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import hfd_buy
from hfd_stock import Catalog, Stock, StockError
from hfd_web import handle

# Made-up part number, brand page and price: a stand-in for an aftermarket line in an old ledger.
OLD = "SYM:OLD-TEST-01"
OLD_MODEL = "活力 舊測試"
PART, MODEL = "SYM:LR7D", "活力 125 FX12T5"


def old_catalog():
    """The catalog as the old ledger knew it, with one aftermarket row."""
    catalog = Catalog()
    row = dict(brand="SYM", part_no="OLD-TEST-01", item="測試副廠皮帶", model=OLD_MODEL, source="NCY", url="https://example.org/")
    catalog.rows.append(row)
    catalog.models.add(("SYM", OLD_MODEL))
    catalog.refs.add(("SYM", "OLD-TEST-01"))
    return catalog


class OldPartsTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "copy.sqlite"
        Stock.init(self.path, "owner", "123456")
        before = Stock(self.path, old_catalog())
        owner = before.login("owner", "123456")
        owner.add_user("tech", "tech", "654321")
        owner.receive(OLD, OLD_MODEL, 5, "100", "測試供應商", "P1", "old-receive")
        owner.receive(PART, MODEL, 2, "90", "測試供應商", "P2", "part-receive")
        owner.open_wo("OLD-WO", "SYM", OLD_MODEL, "old-wo")
        owner.issue("OLD-WO", OLD, 1, "old-issue")
        hfd_buy.save(owner, "rule", OLD, OLD_MODEL, "old-rule", minimum=9, target=12)
        hfd_buy.save(owner, "quote", OLD, OLD_MODEL, "old-quote", supplier="測試供應商", unit_cost="95")
        self.history = self.rows(before)
        before.db.close()

        self.stock = Stock(self.path)
        self.addCleanup(self.stock.db.close)
        self.owner = self.stock.login("owner", "123456")
        self.tech = self.stock.login("tech", "654321")

    @staticmethod
    def rows(stock):
        return [tuple(r) for r in stock.db.execute("SELECT * FROM ledger ORDER BY id")]

    def balance(self):
        return next(r for r in self.owner.stock() if r["ref"] == OLD)

    def web(self, action, **fields):
        other = Stock(self.path)  # the web page opens the file again for every request
        try:
            return handle(other, dict(user="owner", action=action, fields=fields))
        finally:
            other.db.close()

    def test_opens_reads_and_reconciles_without_writing(self):
        digest = hashlib.sha256(self.path.read_bytes()).hexdigest()
        self.assertEqual(self.balance(), dict(ref=OLD, item="測試副廠皮帶", on_hand=4, retired=True, value="400.00", avg_cost="100.00"))
        self.assertFalse(next(r for r in self.owner.stock() if r["ref"] == PART)["retired"])
        self.assertEqual(self.owner.audit(), [])
        self.assertEqual(len(self.owner.ledger("OLD-WO")), 2)
        screen = self.web("read")
        self.assertEqual(screen["prices"][OLD][0]["paid"], 10000)
        self.assertEqual(self.rows(self.stock), self.history)
        self.assertEqual(hashlib.sha256(self.path.read_bytes()).hexdigest(), digest)

    def test_takes_no_purchase_price_or_restock(self):
        for attempt in (
            lambda: self.owner.receive(OLD, OLD_MODEL, 1, "100", "測試供應商", "P3", "x1"),
            lambda: self.owner.receive(OLD, MODEL, 1, "100", "測試供應商", "P3", "x2"),
            lambda: self.web("receive", ref=OLD.lower(), model=OLD_MODEL, qty=1, unit_cost="100", supplier="a", doc_no="b", request_id="x3"),
            lambda: self.web("quote", ref=OLD, model=OLD_MODEL, supplier="a", unit_cost="9", request_id="x4"),
            lambda: self.web("rule", ref=OLD, model=OLD_MODEL, minimum=1, target=2, request_id="x5"),
        ):
            with self.assertRaisesRegex(StockError, "舊料號"):
                attempt()
        with self.assertRaises(StockError):
            self.owner.receive("SYM:NEVER-SEEN", MODEL, 1, "100", "測試供應商", "P3", "x6")
        with self.assertRaises(StockError):
            self.owner.open_wo("NEW", "SYM", OLD_MODEL, "x7")
        # Below its old safety level, yet never on the shopping list.
        self.assertEqual(self.web("read")["low"], [])
        self.assertEqual(self.rows(self.stock), self.history)

    def test_can_be_counted_returned_and_sold_off(self):
        self.tech.return_part("OLD-WO", OLD, 1, "back")
        self.owner.count(OLD, 4, "盤差", "count")
        self.owner.close_wo("OLD-WO", "close")
        self.owner.open_wo("NEW-WO", "SYM", MODEL, "new-wo")
        for refused in (
            lambda: self.owner.issue("NEW-WO", OLD, 1, "y1"),
            lambda: self.tech.sell_off("NEW-WO", OLD, 1, "出清", "y2"),
            lambda: self.owner.sell_off("NEW-WO", OLD, 1, " ", "y3"),
            lambda: self.owner.sell_off("NEW-WO", OLD, 9, "出清", "y4"),
            lambda: self.owner.sell_off("NEW-WO", PART, 1, "出清", "y5"),
        ):
            with self.assertRaises(StockError):
                refused()
        self.web("sell_off", wo="NEW-WO", ref=OLD, qty=3, reason="舊品出清", request_id="sell")
        self.assertEqual(self.balance()["on_hand"], 1)
        self.owner.count(OLD, 0, "報廢", "scrap")
        self.assertEqual((self.balance()["on_hand"], self.balance()["value"]), (0, "0.00"))
        self.assertEqual(self.owner.audit(), [])
        after = self.rows(self.stock)
        self.assertEqual(after[:len(self.history)], self.history)
        sale = next(r for r in self.owner.ledger() if r["note"] == "舊品出清")
        self.assertEqual((sale["kind"], sale["qty"], sale["evidence_url"]), ("issue", -3, None))
        self.assertEqual(json.loads(self.stock.db.execute("SELECT payload FROM ledger WHERE request_id='sell'").fetchone()[0])["override"], "舊品出清")


if __name__ == "__main__":
    unittest.main()
