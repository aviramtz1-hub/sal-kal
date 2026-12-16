"""Run: .venv/bin/python tests/test_shelf.py
Shelf signs and receipts (this fork, "check at the till"): Claude reads a sign (stubbed here), the user saves it, the
app says whether the chain's files publish the same deal at your branches, and a receipt marks each saved sign as
charged right or overcharged."""
import base64
import json
import os
import sys
import tempfile
import time
from types import SimpleNamespace as NS

TMP = tempfile.mkdtemp(prefix="sal-shelf-")
os.environ["BASKET_DB"] = os.path.join(TMP, "basket.db")
os.environ["BASKET_USER_DB"] = os.path.join(TMP, "user.db")
os.environ["ANTHROPIC_API_KEY"] = "test"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from fastapi import HTTPException  # noqa: E402
from app import ai, auth, db as dbmod, guard, server, shelf  # noqa: E402

CH, MILK = "7290027600007", "7290004131074"
calls = []


class Stub:
    answer = {}

    def __init__(self):
        self.messages = self

    def create(self, **kw):
        calls.append(kw)
        return NS(stop_reason="end_turn", content=[NS(type="text", text=json.dumps(Stub.answer))])


ai._client = Stub()
c = dbmod.connect(os.environ["BASKET_DB"])
server.con = lambda: c
server._user.set(auth.user_row(c, 1))
now = int(time.strftime("%Y%m%d%H%M"))
c.execute("INSERT INTO chains VALUES(?, 'שופרסל', 'Shufersal')", (CH,))
c.execute("INSERT INTO products(key, code, name, scope, store_count, chain_count) VALUES(?, ?, 'חלב תנובה 3% 1 ליטר', 'global', 2, 1)", (MILK, MILK))
for st, price in ((1, 7.90), (2, 7.90)):
    c.execute("INSERT INTO prices VALUES(?, ?, ?, ?, ?)", (MILK, CH, st, price, now))
    c.execute("INSERT INTO promos(chain_id, store_id, promo_id, description, start_ts, end_ts, min_qty, discounted_price,"
              " discount_rate, club_only, ts) VALUES(?, ?, 'p1', 'חלב 3 ב 20', ?, ?, 3, 20, 0, 0, ?)", (CH, st, now - 10000, now + 10000, now))
    c.execute("INSERT INTO promo_items VALUES(?, ?, ?, 'p1', ?)", (MILK, CH, st, now))
c.commit()
NEAR = {(CH, 1): 1.2, (CH, 2): 3.4}
server._near_stores = lambda c: NEAR
server.search = lambda q, limit=30: [{"key": MILK, "name": "חלב תנובה 3% 1 ליטר", "img": None}] if "חלב" in q else []

jpg = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8 fake sign").decode()

# reading a sign: Claude's numbers come back trimmed, the photo is kept, the product and the chain are found
Stub.answer = {"chain": "שופרסל דיל", "name": "חלב תנובה 3%", "barcode": "", "regular_price": 7.9, "units": 3,
               "total": 20, "promo_text": "3 ב-20 ₪", "valid_from": "2026-12-01", "valid_to": "31/12/2026",
               "club_only": False, "queries": ["חלב תנובה 3%"]}
r = server.shelf_read(NS(headers={}), {"image": jpg})
assert r["sign"]["units"] == 3 and r["sign"]["total"] == 20 and r["sign"]["valid_to"] == "", r["sign"]
assert r["products"][0]["key"] == MILK and r["chain_id"] == CH, r
assert os.path.exists(os.path.join(TMP, "shelf", r["photo"]))
assert calls[-1]["messages"][0]["content"][0]["type"] == "image"

# saving it: the chain's files publish the same deal at your branches
chk = server.shelf_add({"photo": r["photo"], "key": MILK, "name": "חלב תנובה 3%", "chain_id": CH, "chain_label": "שופרסל",
                        "regular": 7.9, "units": 3, "total": 20, "promo_text": "3 ב-20"})
assert chk["status"] == "open" and chk["published"]["state"] == "match", chk["published"]
# other terms on the sign than in the files: said at once
other = server.shelf_add({"key": MILK, "name": "חלב", "chain_id": CH, "units": 2, "total": 12})
assert other["published"]["state"] == "different", other["published"]
# a deal the files don't have at all
c.execute("DELETE FROM promo_items")
c.commit()
assert shelf.published(c, MILK, CH, NEAR, 2, 12, 7.9)["state"] == "missing"
assert shelf.published(c, MILK, CH, NEAR, 1, 7.9, None)["state"] == "match"  # a plain price that is the shelf price
assert shelf.published(c, MILK, "999", NEAR, 1, 7.9, None)["state"] == "unknown"
assert shelf.published(c, "7290000000001", CH, NEAR, 1, 7.9, None)["state"] == "not_listed"
server.shelf_delete(other["id"])

# bad input is refused; the photo is served only to its household and only by its own name
for body in ({"name": ""}, {"photo": "../user.db", "name": "x"}, {"photo": "0" * 32 + ".jpg", "name": "x"}):
    try:
        server.shelf_add(body)
        raise AssertionError(body)
    except HTTPException as e:
        assert e.status_code == 400, body
assert server.shelf_photo(r["photo"]).status_code == 200
for name in ("../basket.db", "0" * 32 + ".jpg"):
    try:
        server.shelf_photo(name)
        raise AssertionError(name)
    except HTTPException as e:
        assert e.status_code == 404

# the arithmetic of a sign at the till
sign = {"units": 3, "total": 20, "regular": 7.9}
assert shelf.verdict(sign, 3, 20)["state"] == "ok"
assert shelf.verdict(sign, 3, 23.7) == {"state": "overcharged", "expected": 20, "paid": 23.7, "qty": 3, "diff": 3.7}
assert shelf.verdict(sign, 4, 27.9)["state"] == "ok"           # one more at the regular price
assert shelf.verdict(sign, 2, 15.8)["state"] == "short"        # two of a "3 for" deal: no deal
assert shelf.verdict(sign, 6, 40.03)["state"] == "ok"          # rounding
assert shelf.verdict({"units": 1, "total": 9.9}, 2, 21)["state"] == "overcharged"
assert shelf.verdict({"units": 3, "total": 20}, 4, 30)["state"] == "unknown"  # a 4th unit at an unknown price

# the receipt: the saved sign is found on it and charged more than the sign says
Stub.answer = {"chain": "שופרסל", "store": "כפר סבא", "date": "2026-12-16", "total": 120.5,
               "lines": [{"name": "חלב תנובה 3%", "barcode": "", "qty": 3, "paid": 23.7}],
               "matches": [{"check_id": chk["id"], "line_text": "חלב תנובה 3%", "qty": 3, "paid": 23.7},
                           {"check_id": 999, "line_text": "x", "qty": 1, "paid": 1}]}
out = server.shelf_receipt({"images": [jpg, jpg]})
assert [x["state"] for x in out["results"]] == ["overcharged"] and out["results"][0]["diff"] == 3.7, out
assert out["receipt"]["total"] == 120.5 and len(out["receipt"]["lines"]) == 1
blocks = calls[-1]["messages"][0]["content"]
assert [b["type"] for b in blocks] == ["image", "image", "text"] and f"check_id {chk['id']}" in blocks[-1]["text"]
lst = server.shelf_list()
assert lst["checks"][0]["status"] == "overcharged" and lst["receipts"][0]["store"] == "כפר סבא"
assert server.shelf_photo(lst["checks"][0]["photo"]).status_code == 200
server.shelf_status(chk["id"], {"status": "open"})
try:
    server.shelf_status(chk["id"], {"status": "paid"})
    raise AssertionError("bad status")
except HTTPException as e:
    assert e.status_code == 400

# another account sees none of it
server._user.set({"id": 2})
assert server.shelf_list()["checks"] == []
try:
    server.shelf_photo(r["photo"])
    raise AssertionError("other account")
except HTTPException as e:
    assert e.status_code == 404
server._user.set(auth.user_row(c, 1))

# photos may be bigger than other requests, only on these paths
assert "/api/shelf/receipt" in guard.PHOTO_PATHS and guard.PHOTO_BODY > guard.MAX_BODY
print("ok")
