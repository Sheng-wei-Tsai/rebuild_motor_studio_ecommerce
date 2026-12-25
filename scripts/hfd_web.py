"""Internal stdin bridge for the loopback-only owner console. No network listener."""
import hfd_buy
import json
import os
import sys
from contextlib import closing

from hfd_stock import Session, Stock, StockError

ACTIONS = {
    "quote": "ref model supplier unit_cost",
    "rule": "ref model minimum target",
    "receive": "ref model qty unit_cost supplier doc_no",
    "count": "ref counted reason",
    "open_wo": "wo brand model",
    "issue": "wo ref qty",
    "sell_off": "wo ref qty reason",
    "return_part": "wo ref qty",
    "close_wo": "wo",
}


def handle(stock, request):
    user = request["user"]
    action = request["action"]
    if action == "login":
        session = stock.login(user, request["pin"])
        session._need("owner")
    else:
        # Only the server supplies the authenticated identity from its session map.
        row = stock.db.execute("SELECT role FROM users WHERE active=1 AND name=?", (user,)).fetchone()
        if not row or row["role"] != "owner":
            raise StockError("請重新登入")
        session = Session(stock, user, "owner")
    result = {}
    if action in ACTIONS:
        fields = ACTIONS[action].split() + ["request_id"]
        args = {k: request["fields"][k] for k in fields}
        for k, v in args.items():
            if k in ("qty", "counted", "minimum", "target"):
                if type(v) is not int or not 0 <= v <= 1000000:
                    raise StockError("請核對數量")
            elif not isinstance(v, str) or not v.strip() or len(v) > 160:
                raise StockError("資料欄位不完整或過長")
            else:
                args[k] = v.strip()
        result = (hfd_buy.save(session, action, **args) if action in ("rule", "quote")
                  else getattr(session, action)(**args))
    elif action not in ("login", "read"):
        raise StockError("不支援此操作")
    stock.db.execute("BEGIN")
    balances = session.stock()
    return dict(user=user, stock=balances, **hfd_buy.overview(session, balances), orders=session.work_orders(),
                ledger=session.ledger()[:200], duplicate=result.get("duplicate", False))


if __name__ == "__main__":
    try:
        db = Stock(os.environ["HFD_STOCK_DB"])
        with closing(db.db):
            print(json.dumps(handle(db, json.load(sys.stdin)), ensure_ascii=False))
    except StockError as error:
        print(json.dumps({"error": str(error)}))
    except (KeyError, ValueError, TypeError, OverflowError):
        print(json.dumps({"error": "請核對輸入欄位"}))
