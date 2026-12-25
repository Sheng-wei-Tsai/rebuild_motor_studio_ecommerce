"""Local shop terminal. PINs are read interactively and never passed as arguments."""
import argparse
import getpass
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from hfd_stock import Catalog, DEFAULT_DB, Stock, StockError


def main():
    parser = argparse.ArgumentParser(description="好發達離線庫存。料號格式 BRAND:PART-NO，異動請使用唯一單據識別碼。")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--user", default="owner", help="登入帳號，init 時為店主帳號")
    commands = parser.add_subparsers(dest="command", required=True)
    fields = {
        "catalog": "text model?", "init": "", "add-user": "name role",
        "receive": "ref model qty unit_cost supplier doc_no request_id",
        "open-wo": "wo brand model request_id", "close-wo": "wo request_id",
        "issue": "wo ref qty request_id override_reason?",
        "sell-off": "wo ref qty reason request_id",
        "return-part": "wo ref qty request_id", "count": "ref counted reason request_id",
        "stock": "", "ledger": "wo?", "work-orders": "", "audit": "",
    }
    for cmd, spec in fields.items():
        sub = commands.add_parser(cmd)
        for field in spec.split():
            name = field.rstrip("?")
            sub.add_argument(name, type=int if name in ("qty", "counted") else str,
                             nargs="?" if field.endswith("?") else None)
    args = parser.parse_args()
    values = {k: v for k, v in vars(args).items() if k not in ("db", "user", "command") and v is not None}
    if args.command == "catalog":
        return [row for rows in Catalog().find(**values).values() for row in rows]
    if args.command == "init":
        Stock.init(args.db, args.user, new_pin())
        return "已建立空白庫存"
    stock = Stock(args.db)
    with closing(stock.db):
        session = stock.login(args.user, getpass.getpass("PIN: "))
        if args.command == "add-user":
            session.add_user(**values, pin=new_pin())
            return "已建立帳號"
        return getattr(session, args.command.replace("-", "_"))(**values)


def new_pin():
    pin = getpass.getpass("新 PIN: ")
    if pin != getpass.getpass("再次輸入: "):
        raise StockError("兩次 PIN 不一致")
    return pin


if __name__ == "__main__":
    try:
        print(json.dumps(main(), ensure_ascii=False, indent=2))
    except (StockError, sqlite3.Error, OverflowError, OSError) as error:
        raise SystemExit(str(error))
