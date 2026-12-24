"""Playwright-only server. Never reuse the operator's stock database."""
import os
import subprocess
import tempfile
from pathlib import Path

from hfd_stock import Stock

with tempfile.TemporaryDirectory() as temp:
    path = Path(temp) / "training.sqlite"
    Stock.init(path, "owner", "881122")
    db = Stock(path)
    db.login("owner", "881122").add_user("tech", "tech", "441122")
    db.db.close()
    subprocess.run(["npm", "run", "dev", "--", "--hostname", "127.0.0.1", "--port", os.environ.get("PW_PORT", "3107")],
                   env={**os.environ, "HFD_STOCK_DB": str(path)}, check=True)
