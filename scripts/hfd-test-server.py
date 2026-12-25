"""Playwright-only server. Never reuse the operator's stock database."""
import os
import subprocess
import tempfile
from pathlib import Path

from hfd_stock import Catalog, Stock

with tempfile.TemporaryDirectory() as temp:
    path = Path(temp) / "training.sqlite"
    Stock.init(path, "owner", "881122")
    # The ledger also holds a made-up part from before the manufacturer-only rule.
    catalog = Catalog()
    old = dict(brand="SYM", part_no="OLD-TEST-01", item="測試副廠皮帶", model="活力 舊測試", source="NCY", url="https://example.org/")
    catalog.rows.append(old)
    catalog.models.add((old["brand"], old["model"]))
    db = Stock(path, catalog)
    owner = db.login("owner", "881122")
    owner.add_user("tech", "tech", "441122")
    for name in ("desktop", "mobile"):
        owner.open_wo("OLD-" + name, old["brand"], old["model"], "old-wo-" + name)
    owner.receive("SYM:OLD-TEST-01", old["model"], 8, "100", "測試供應商", "OLD-1", "old-receive")
    db.db.close()
    subprocess.run(["npm", "run", "dev", "--", "--hostname", "127.0.0.1", "--port", os.environ.get("PW_PORT", "3107")],
                   env={**os.environ, "HFD_STOCK_DB": str(path)}, check=True)
