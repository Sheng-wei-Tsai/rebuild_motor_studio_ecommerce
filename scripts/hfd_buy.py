"""Owner-only purchasing settings and comparison, using the existing local metadata store."""
import json
from hfd_stock import StockError, money_to_cents, _now


def save(session, action, ref, model, request_id, **fields):
    session._need("owner")
    brand, number, evidence = session._verify(ref, model)
    if action == "rule":
        if fields["target"] <= fields["minimum"] and (fields["target"] or fields["minimum"]):
            raise StockError("目標量必須大於安全量，兩者皆為零可停用")
    elif action == "quote":
        fields["price"] = money_to_cents(fields.pop("unit_cost"))
    else:
        raise StockError("未知採購設定")
    record = dict(action=action, ref=brand+":"+number, item=evidence["item"], **fields)
    key = "purchase:"+request_id
    db = session.db
    db.execute("BEGIN IMMEDIATE")
    try:
        old = db.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
        if old:
            if json.loads(old[0])["record"] != record:
                raise StockError("重複的異動識別碼")
        else:
            db.execute("INSERT INTO meta VALUES (?,?)", (key, json.dumps(dict(
                user=session.user, at=_now(), after=db.execute("SELECT COALESCE(MAX(id),0) FROM ledger").fetchone()[0], record=record), ensure_ascii=False)))
        db.commit()
        return {"duplicate": bool(old)}
    except BaseException:
        db.rollback()
        raise


def overview(session, stock):
    session._need("owner")
    prices, rules = {}, {}
    for row in session.db.execute("""
        SELECT id, brand, part_no, supplier, cost_cents / qty AS price, at, doc_no
        FROM ledger WHERE id IN (SELECT MAX(id) FROM ledger WHERE kind='receive'
        GROUP BY brand, part_no, supplier)"""):
        ref = row["brand"]+":"+row["part_no"]
        prices.setdefault(ref, {})[row["supplier"]] = dict(
            last=row["id"], supplier=row["supplier"], paid=row["price"], purchased=row["at"], doc=row["doc_no"])
    for row in session.db.execute("SELECT value FROM meta WHERE key LIKE 'purchase:%' ORDER BY rowid"):
        data = json.loads(row[0])
        r = data["record"]
        ref = r["ref"]
        if r["action"] == "rule":
            rules[ref] = r
        else:
            supplier = r["supplier"]
            prices.setdefault(ref, {}).setdefault(supplier, dict(supplier=supplier)).update(
                quote=r["price"], quoted=data["at"], after=data.get("after", -1))
    for ref, entries in prices.items():
        for entry in entries.values():
            entry["price"] = entry["quote"] if entry.get("after", -1) >= entry.get("last", 0) else entry.get("paid", entry.get("quote"))
        prices[ref] = sorted(entries.values(), key=lambda e: (e["price"], e["supplier"]))
    balances = {b["ref"]: b["on_hand"] for b in stock}
    low = []
    for ref, rule in rules.items():
        if tuple(ref.split(":", 1)) not in session.s.catalog.refs:
            continue  # an old part number keeps its history but is never restocked
        have = balances.get(ref, 0)
        if rule["target"] and have <= rule["minimum"]:
            low.append(dict(**rule, have=have, need=rule["target"]-have))
    return dict(prices=prices, rules=rules, low=sorted(low, key=lambda r: r["have"]))
