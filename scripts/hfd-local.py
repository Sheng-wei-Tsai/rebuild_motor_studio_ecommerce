"""Start the owner console on the shop computer only."""
import os

from hfd_stock import DEFAULT_DB, ROOT

os.chdir(ROOT)
if not DEFAULT_DB.is_file():
    raise SystemExit("尚未建立帳本。首次使用請執行 python3 scripts/hfd-stock.py init 設定店主 PIN。")
os.environ["HFD_STOCK_DB"] = str(DEFAULT_DB)
print("店主後台 http://127.0.0.1:3108/admin/stock", flush=True)
os.execvp("npm", ["npm", "run", "dev", "--", "--hostname", "127.0.0.1", "--port", "3108"])
