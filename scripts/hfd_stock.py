"""好發達 real stock ledger: purchases, inventory, cost, and work-order part issues.

Offline, local-only SQLite. Separate from the Next.js simulation (no shared code or data).
The real database starts empty; nothing here invents stock or cost.

Rules enforced here (not only in the CLI):
- Parts must exist in data/hfd-parts.csv and be confirmed against a catalog model.
- That catalog holds the five Taiwan manufacturer sources only (hfd_sources.py). A part
  number bought before that rule stays in the ledger: it can be read, audited, counted,
  returned and sold off by the owner with a reason, but never bought, priced or restocked.
- Owner: receive stock with supplier cost, open/close work orders, stocktake, see costs.
- Technician: issue/return parts on open work orders, see quantities only (never cost).
- Stock can never go negative (CHECK constraint + check before write).
- Every write carries a request_id; repeating it is a no-op, reusing it for a
  different payload is refused. The ledger is append-only (UPDATE/DELETE blocked).
- Work orders hold only a work-order number and catalog vehicle model: no customer data.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path

from hfd_sources import read_parts

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "data/hfd-parts.csv"
DEFAULT_DB = ROOT / "var/hfd-stock/real.sqlite"
SCHEMA_VERSION = "1"

SCHEMA = """
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE users(
  name TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('owner','tech')),
  salt TEXT NOT NULL, pin_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE stock(
  brand TEXT NOT NULL, part_no TEXT NOT NULL, item TEXT NOT NULL,
  on_hand INTEGER NOT NULL DEFAULT 0 CHECK(on_hand >= 0),
  value_cents INTEGER NOT NULL DEFAULT 0 CHECK(value_cents >= 0),
  CHECK(on_hand > 0 OR value_cents = 0),
  PRIMARY KEY(brand, part_no));
CREATE TABLE work_orders(
  wo TEXT PRIMARY KEY, brand TEXT NOT NULL, model TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('open','closed')), opened_by TEXT NOT NULL, opened_at TEXT NOT NULL);
CREATE TABLE ledger(
  id INTEGER PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL,
  at TEXT NOT NULL, user TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('receive','issue','return','count','wo_open','wo_close')),
  brand TEXT, part_no TEXT, qty INTEGER NOT NULL DEFAULT 0, cost_cents INTEGER NOT NULL DEFAULT 0,
  wo TEXT, supplier TEXT, doc_no TEXT, note TEXT, evidence_url TEXT);
CREATE INDEX ledger_wo ON ledger(wo, brand, part_no);
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
"""


class StockError(Exception):
    """A refused operation; the database is left unchanged."""


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _hash(pin, salt):
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), 200_000).hex()


def money_to_cents(text):
    try:
        value = Decimal(str(text))
    except InvalidOperation:
        raise StockError("成本格式錯誤") from None
    if not value.is_finite() or value <= 0 or value > 92233720368547758 or value != value.quantize(Decimal("0.01")):
        raise StockError("單位成本須為大於 0、最多兩位小數的實際進價")
    return int(value * 100)


def cents(value):
    return f"{Decimal(value) / 100:.2f}"


def _qty(value):
    if not isinstance(value, int) or isinstance(value, bool) or value <= 0:
        raise StockError("數量須為正整數")
    return value


class Catalog:
    """Read-only view of data/hfd-parts.csv (the only accepted part source)."""

    def __init__(self, path=CATALOG):
        try:
            self.rows = read_parts(path)
        except ValueError as error:
            raise StockError(f"目錄含有非原廠資料，拒絕使用：{error}") from None
        for row in self.rows:
            row["part_no"] = row["part_no"].upper()
        self.models = {(r["brand"], r["model"]) for r in self.rows}
        self.refs = {(r["brand"], r["part_no"]) for r in self.rows}

    def find(self, text="", model=""):
        terms = text.upper().replace("-", "").split()
        hits = {}
        for r in self.rows:
            if model and r["model"] != model:
                continue
            blob = "|".join([r["brand"], r["part_no"], r["item"], r["model"]]).upper().replace("-", "")
            if all(t in blob for t in terms):
                hits.setdefault((r["brand"], r["part_no"]), []).append(r)
        return hits

    def evidence(self, brand, part_no, model):
        for r in self.rows:
            if (r["brand"], r["part_no"], r["model"]) == (brand, part_no, model):
                return r
        return None


def parse_ref(ref):
    brand, sep, part_no = ref.partition(":")
    if not sep or not brand or not part_no:
        raise StockError("料號請用 品牌:料號，例如 YAMAHA:2JS-E7641-10")
    return brand.strip().upper(), part_no.strip().upper()


class Stock:
    def __init__(self, path=DEFAULT_DB, catalog=None):
        self.path = Path(path)
        if not self.path.exists():
            raise StockError(f"找不到正式庫存檔 {self.path}，請先執行 init")
        self.db = sqlite3.connect(self.path, isolation_level=None, timeout=10)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        meta = dict(self.db.execute("SELECT key, value FROM meta"))
        if meta.get("mode") != "real" or meta.get("schema") != SCHEMA_VERSION:
            raise StockError("不是好發達正式庫存檔（mode/schema 不符），拒絕開啟")
        self.catalog = catalog or Catalog()

    # ---- setup -----------------------------------------------------------------
    @staticmethod
    def init(path, owner, pin):
        path = Path(path)
        if path.exists():
            raise StockError("庫存檔已存在，不覆寫")
        if len(pin) < 6:
            raise StockError("PIN 至少 6 碼")
        path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(path)
        with db:
            db.executescript(SCHEMA)
            db.executemany("INSERT INTO meta VALUES (?,?)",
                           [("mode", "real"), ("schema", SCHEMA_VERSION), ("created_at", _now())])
            salt = secrets.token_hex(16)
            db.execute("INSERT INTO users(name, role, salt, pin_hash) VALUES (?,?,?,?)",
                       (owner, "owner", salt, _hash(pin, salt)))
        db.close()
        os.chmod(path, 0o600)

    def login(self, name, pin):
        row = self.db.execute("SELECT * FROM users WHERE name=? AND active=1", (name,)).fetchone()
        if not row or not hmac.compare_digest(row["pin_hash"], _hash(pin, row["salt"])):
            raise StockError("帳號或 PIN 錯誤")
        return Session(self, row["name"], row["role"])


class Session:
    def __init__(self, stock, user, role):
        self.s, self.db, self.user, self.role = stock, stock.db, user, role

    def _need(self, *roles):
        if self.role not in roles:
            raise StockError("權限不足：此操作限 " + "、".join({"owner": "店主", "tech": "技師"}[r] for r in roles))

    def _tx(self, request_id, payload, apply):
        """Run apply() once per request_id inside one IMMEDIATE transaction."""
        if not request_id.strip() or len(request_id) > 80:
            raise StockError("每筆異動需要 request_id（單據或掃碼編號）")
        body = json.dumps(payload, ensure_ascii=False, sort_keys=True)
        self.db.execute("BEGIN IMMEDIATE")
        try:
            old = self.db.execute("SELECT payload FROM ledger WHERE request_id=?", (request_id,)).fetchone()
            if old:
                self.db.execute("ROLLBACK")
                if old["payload"] != body:
                    raise StockError("request_id 已用於另一筆不同的異動，拒絕")
                return {"duplicate": True, "request_id": request_id}
            result = apply(body)
            self.db.execute("COMMIT")
            return result
        except BaseException:
            if self.db.in_transaction:
                self.db.execute("ROLLBACK")
            raise

    def _log(self, body, request_id, kind, **f):
        self.db.execute(
            "INSERT INTO ledger(request_id,payload,at,user,kind,brand,part_no,qty,cost_cents,wo,supplier,doc_no,note,evidence_url)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (request_id, body, _now(), self.user, kind, f.get("brand"), f.get("part_no"), f.get("qty", 0),
             f.get("cost_cents", 0), f.get("wo"), f.get("supplier"), f.get("doc_no"), f.get("note"),
             f.get("evidence_url")))

    def _verify(self, ref, model):
        brand, part_no = parse_ref(ref)
        ev = self.s.catalog.evidence(brand, part_no, model)
        if not ev and self._retired(brand, part_no):
            raise StockError(f"{brand}:{part_no} 是舊料號，不在台灣原廠目錄；只能盤點與出清，不能進貨、報價或補貨")
        if not ev:
            raise StockError(f"目錄中沒有 {brand}:{part_no} 適用 {model} 的紀錄，請先用 catalog 查詢核對")
        return brand, part_no, ev

    # ---- owner -----------------------------------------------------------------
    def add_user(self, name, role, pin):
        self._need("owner")
        if role not in ("owner", "tech") or len(pin) < 6 or not name:
            raise StockError("角色須為 owner/tech，PIN 至少 6 碼")
        salt = secrets.token_hex(16)
        try:
            with self.db:
                self.db.execute("INSERT INTO users(name, role, salt, pin_hash) VALUES (?,?,?,?)",
                                (name, role, salt, _hash(pin, salt)))
        except sqlite3.IntegrityError:
            raise StockError("使用者已存在") from None

    def receive(self, ref, model, qty, unit_cost, supplier, doc_no, request_id):
        """進貨：catalog-verified part, real supplier unit cost, supplier and document required."""
        self._need("owner")
        qty, unit = _qty(qty), money_to_cents(unit_cost)
        if not supplier.strip() or not doc_no.strip():
            raise StockError("進貨需填供應商與進貨單號")
        brand, part_no, ev = self._verify(ref, model)
        payload = {"kind": "receive", "ref": f"{brand}:{part_no}", "model": model, "qty": qty,
                   "unit_cents": unit, "supplier": supplier, "doc_no": doc_no}

        def apply(body):
            total = unit * qty
            self.db.execute("INSERT INTO stock(brand, part_no, item) VALUES (?,?,?) ON CONFLICT DO NOTHING",
                            (brand, part_no, ev["item"]))
            self.db.execute("UPDATE stock SET on_hand=on_hand+?, value_cents=value_cents+? WHERE brand=? AND part_no=?",
                            (qty, total, brand, part_no))
            self._log(body, request_id, "receive", brand=brand, part_no=part_no, qty=qty, cost_cents=total,
                      supplier=supplier, doc_no=doc_no, evidence_url=ev["url"])
            return {"ref": f"{brand}:{part_no}", "received": qty}
        return self._tx(request_id, payload, apply)

    def open_wo(self, wo, brand, model, request_id):
        self._need("owner")
        brand = brand.upper()
        if not wo.strip() or (brand, model) not in self.s.catalog.models:
            raise StockError("工單號必填，車型須從目錄車型選取")

        def apply(body):
            try:
                self.db.execute("INSERT INTO work_orders VALUES (?,?,?,?,?,?)", (wo, brand, model, "open", self.user, _now()))
            except sqlite3.IntegrityError:
                raise StockError("工單號已存在") from None
            self._log(body, request_id, "wo_open", wo=wo, note=f"{brand} {model}")
            return {"wo": wo, "status": "open"}
        return self._tx(request_id, {"kind": "wo_open", "wo": wo, "brand": brand, "model": model}, apply)

    def close_wo(self, wo, request_id):
        self._need("owner")

        def apply(body):
            if self._wo(wo)["status"] != "open":
                raise StockError("工單已結案")
            self.db.execute("UPDATE work_orders SET status='closed' WHERE wo=?", (wo,))
            self._log(body, request_id, "wo_close", wo=wo)
            return {"wo": wo, "status": "closed"}
        return self._tx(request_id, {"kind": "wo_close", "wo": wo}, apply)

    def count(self, ref, counted, reason, request_id):
        """盤點：set on-hand to the physical count; value scales at current average cost."""
        self._need("owner")
        brand, part_no = parse_ref(ref)
        if not isinstance(counted, int) or isinstance(counted, bool) or counted < 0 or not reason.strip():
            raise StockError("盤點數量須為 0 以上整數並填寫原因")

        def apply(body):
            row = self._stock(brand, part_no)
            delta = counted - row["on_hand"]
            if delta > 0 and row["on_hand"] == 0:
                raise StockError("帳上為 0 卻盤盈，無成本依據；請以進貨單入帳")
            value = row["value_cents"] if counted == row["on_hand"] else (
                0 if counted == 0 else round(row["value_cents"] * counted / row["on_hand"]))
            self.db.execute("UPDATE stock SET on_hand=?, value_cents=? WHERE brand=? AND part_no=?",
                            (counted, value, brand, part_no))
            self._log(body, request_id, "count", brand=brand, part_no=part_no, qty=delta,
                      cost_cents=value - row["value_cents"], note=reason)
            return {"ref": ref, "on_hand": counted, "delta": delta}
        return self._tx(request_id, {"kind": "count", "ref": f"{brand}:{part_no}", "counted": counted, "reason": reason}, apply)

    # ---- technician (owner may also act) -------------------------------------------
    def issue(self, wo, ref, qty, request_id, override_reason=""):
        """領料 to an open work order. Part must fit the work order's catalog model."""
        self._need("owner", "tech")
        qty = _qty(qty)
        brand, part_no = parse_ref(ref)
        override_reason = override_reason.strip()
        if override_reason:
            self._need("owner")
        payload = {"kind": "issue", "wo": wo, "ref": f"{brand}:{part_no}", "qty": qty, "override": override_reason}

        def apply(body):
            order = self._open_wo(wo)
            ev = self.s.catalog.evidence(brand, part_no, order["model"]) if order["brand"] == brand else None
            if not ev and not override_reason:
                raise StockError(f"{brand}:{part_no} 不在工單車型 {order['model']} 的目錄適用清單；請核對料號（店主可註明原因放行）")
            row = self._stock(brand, part_no)
            if row["on_hand"] < qty:
                raise StockError(f"庫存不足：{brand}:{part_no} 現有 {row['on_hand']}，需要 {qty}")
            cost = row["value_cents"] if row["on_hand"] == qty else round(row["value_cents"] * qty / row["on_hand"])
            self.db.execute("UPDATE stock SET on_hand=on_hand-?, value_cents=value_cents-? WHERE brand=? AND part_no=?",
                            (qty, cost, brand, part_no))
            self._log(body, request_id, "issue", brand=brand, part_no=part_no, qty=-qty, cost_cents=-cost, wo=wo,
                      note=override_reason or None, evidence_url=ev["url"] if ev else None)
            return {"wo": wo, "ref": f"{brand}:{part_no}", "issued": qty, "on_hand": row["on_hand"] - qty}
        return self._tx(request_id, payload, apply)

    def sell_off(self, wo, ref, qty, reason, request_id):
        """出清：owner issues an old part number, with a reason, to any open work order."""
        self._need("owner")
        if not self._retired(*parse_ref(ref)):
            raise StockError("出清只用於不在原廠目錄的舊料號，這個料號請用領料")
        if not reason.strip():
            raise StockError("出清請填寫原因")
        return self.issue(wo, ref, qty, request_id, reason)

    def return_part(self, wo, ref, qty, request_id):
        """退料 from an open work order, at the cost it was issued."""
        self._need("owner", "tech")
        qty = _qty(qty)
        brand, part_no = parse_ref(ref)

        def apply(body):
            self._open_wo(wo)
            net = self.db.execute(
                "SELECT -COALESCE(SUM(qty),0) q, -COALESCE(SUM(cost_cents),0) c FROM ledger"
                " WHERE wo=? AND brand=? AND part_no=? AND kind IN ('issue','return')", (wo, brand, part_no)).fetchone()
            if net["q"] < qty:
                raise StockError(f"退料數量超過此工單已領 {net['q']}")
            cost = net["c"] if net["q"] == qty else round(net["c"] * qty / net["q"])
            self.db.execute("UPDATE stock SET on_hand=on_hand+?, value_cents=value_cents+? WHERE brand=? AND part_no=?",
                            (qty, cost, brand, part_no))
            self._log(body, request_id, "return", brand=brand, part_no=part_no, qty=qty, cost_cents=cost, wo=wo)
            return {"wo": wo, "ref": f"{brand}:{part_no}", "returned": qty}
        return self._tx(request_id, {"kind": "return", "wo": wo, "ref": f"{brand}:{part_no}", "qty": qty}, apply)

    # ---- reads (cost only for owner) --------------------------------------------------
    def stock(self):
        rows = self.db.execute("SELECT * FROM stock ORDER BY brand, part_no").fetchall()
        out = []
        for r in rows:
            item = {"ref": f"{r['brand']}:{r['part_no']}", "item": r["item"], "on_hand": r["on_hand"],
                    "retired": self._retired(r["brand"], r["part_no"])}
            if self.role == "owner":
                item["value"] = cents(r["value_cents"])
                item["avg_cost"] = cents(r["value_cents"] / r["on_hand"]) if r["on_hand"] else None
            out.append(item)
        return out

    def ledger(self, wo=None):
        sql, args = "SELECT * FROM ledger", []
        if self.role == "tech":
            sql += " WHERE kind IN ('issue','return')"
        if wo:
            sql += (" AND" if "WHERE" in sql else " WHERE") + " wo=?"
            args.append(wo)
        rows = self.db.execute(sql + " ORDER BY id", args).fetchall()
        keep = ["id", "at", "user", "kind", "brand", "part_no", "qty", "wo", "note"]
        if self.role == "owner":
            keep += ["cost_cents", "supplier", "doc_no", "evidence_url"]
        return [{k: r[k] for k in keep} for r in rows]

    def work_orders(self):
        sql = "SELECT wo, brand, model, status FROM work_orders"
        if self.role == "tech":
            sql += " WHERE status='open'"
        return [dict(r) for r in self.db.execute(sql + " ORDER BY wo")]

    def audit(self):
        """Owner check: stock table equals the sum of the ledger."""
        self._need("owner")
        bad = self.db.execute("""
          SELECT s.brand, s.part_no, s.on_hand, s.value_cents, COALESCE(SUM(l.qty),0) q, COALESCE(SUM(l.cost_cents),0) c
          FROM stock s LEFT JOIN ledger l USING(brand, part_no) GROUP BY s.brand, s.part_no
          HAVING s.on_hand != q OR s.value_cents != c""").fetchall()
        return [dict(r) for r in bad]

    # ---- helpers ------------------------------------------------------------------
    def _retired(self, brand, part_no):
        """In this ledger, but no longer in the manufacturer catalog."""
        return (brand, part_no) not in self.s.catalog.refs and bool(self.db.execute(
            "SELECT 1 FROM stock WHERE brand=? AND part_no=?", (brand, part_no)).fetchone())

    def _wo(self, wo):
        row = self.db.execute("SELECT * FROM work_orders WHERE wo=?", (wo,)).fetchone()
        if not row:
            raise StockError("工單不存在")
        return row

    def _open_wo(self, wo):
        row = self._wo(wo)
        if row["status"] != "open":
            raise StockError("工單已結案，不能領退料")
        return row

    def _stock(self, brand, part_no):
        row = self.db.execute("SELECT * FROM stock WHERE brand=? AND part_no=?", (brand, part_no)).fetchone()
        if not row:
            raise StockError(f"{brand}:{part_no} 尚無進貨紀錄（庫存 0）")
        return row
