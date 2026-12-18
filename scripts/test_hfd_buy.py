import tempfile
import unittest
from pathlib import Path

from hfd_stock import Stock, StockError
from hfd_web import handle


class BuyingTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "stock.sqlite"
        Stock.init(self.path, "owner", "123456")
        self.stock = Stock(self.path)
        self.addCleanup(self.stock.db.close)
        self.owner = self.stock.login("owner", "123456")
        self.owner.add_user("employee", "tech", "654321")
        self.ref = "KYMCO:08401-08-2"
        self.model = "GP125"

    def call(self, action, key="id", user="owner", **fields):
        request = dict(user=user, action=action, fields=dict(
            ref=self.ref, model=self.model, request_id=key, **fields))
        other = Stock(self.path)
        try:
            return handle(other, request)
        finally:
            other.db.close()

    def test_threshold_and_replay(self):
        self.owner.receive(self.ref, self.model, 2, "90", "A", "R", "receipt")
        result = self.call("rule", minimum=2, target=5)
        self.assertEqual(result["low"][0]["need"], 3)
        self.assertTrue(self.call("rule", minimum=2, target=5)["duplicate"])
        with self.assertRaises(StockError):
            self.call("rule", minimum=2, target=6)
        self.owner.receive(self.ref, self.model, 1, "91", "A", "R2", "receipt2")
        self.assertEqual(self.call("read")["low"], [])
        self.owner.count(self.ref, 0, "count", "count1")
        self.assertEqual(self.call("read")["low"][0]["need"], 5)
        self.assertEqual(self.call("rule", "off", minimum=0, target=0)["low"], [])

    def test_compare_all_history_and_reprice(self):
        self.owner.receive(self.ref, self.model, 2, "99.99", "A", "R", "receipt")
        for i in range(201):
            self.owner.count(self.ref, 2, "count", str(i))
        self.call("quote", "q", supplier="B", unit_cost="100")
        self.call("quote", "q2", supplier="A", unit_cost="101")
        data = self.call("read")
        prices = data["prices"][self.ref]
        self.assertEqual([p["price"] for p in prices], [10000,10100])
        self.assertEqual(prices[1]["paid"], 9999)
        self.assertEqual(data["stock"][0]["on_hand"], 2)
        self.assertEqual(self.owner.audit(), [])

    def test_reject_nonowner_and_invalid_fields(self):
        for fields in [dict(user="employee"),dict(unit_cost="NaN"),dict(supplier=" ")]:
            with self.assertRaises(StockError):
                self.call("quote", **(dict(supplier="test", unit_cost="9") | fields))
        for n in [-1,True,4,1.5]:
            with self.assertRaises(StockError):
                self.call("rule",minimum=n,target=4)
        self.assertEqual(self.call("read")["prices"], {})


if __name__ == "__main__":
    unittest.main()
