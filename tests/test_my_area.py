"""Run: .venv/bin/python tests/test_my_area.py
"My area": a set of towns. A branch counts by its town (its City field), whatever its distance from home; the
neighbour town's branch next door doesn't."""
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
tmp = tempfile.mkdtemp(prefix="sal-area-")
os.environ["BASKET_DB"] = os.path.join(tmp, "basket.db")
os.environ["BASKET_USER_DB"] = os.path.join(tmp, "user.db")
from app import db, engine, geo  # noqa: E402

ts = lambda hours_ago: int(time.strftime("%Y%m%d%H%M", time.localtime(time.time() - hours_ago * 3600)))
NOW = int(time.strftime("%Y%m%d%H%M"))


def ean(body):
    s = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(body))
    return body + str((10 - s % 10) % 10)


c = db.connect(os.environ["BASKET_DB"])
c.execute("CREATE TABLE IF NOT EXISTS towns(code INTEGER PRIMARY KEY, name TEXT)")
c.executemany("INSERT INTO towns VALUES(?,?)", [(6900, "כפר סבא"), (9700, "הוד השרון"), (8700, "רעננה")])
CID = "7290000000001"
c.execute("INSERT INTO chains(chain_id, name_he) VALUES(?, 'רשת')", (CID,))
BAR = ean("729001234567")
c.execute("INSERT INTO products(key, code, name, manufacturer, quantity, unit, is_weighted, scope, store_count,"
          " chain_count, min_price, max_price, norm) VALUES(?,?,?,'','','',0,'global',3,1,5,7,NULL)", (BAR, BAR, "חלב"))
for sid, city, p in ((1, "6900", 6.0), (2, "הוד השרון", 5.0), (3, "8700", 4.0)):
    c.execute("INSERT INTO stores(chain_id, store_id, name, address, city, store_type, sub_chain, price_full_ts,"
              " promo_full_ts, last_price_ts) VALUES(?,?,?,'','',1,'',100,?,?)", (CID, sid, f"Branch {sid}", ts(1), ts(1)))
    c.execute("UPDATE stores SET city=? WHERE chain_id=? AND store_id=?", (city, CID, sid))
    c.execute("INSERT INTO prices VALUES(?,?,?,?,?)", (BAR, CID, sid, p, 100))
c.execute("INSERT OR IGNORE INTO item_names VALUES(?,?,?,?)", (BAR, CID, "חלב", NOW))
c.commit()

towns = geo.store_towns(c)
assert towns[(CID, 1)] == 6900 and towns[(CID, 2)] == 9700 and towns[(CID, 3)] == 8700, towns
assert geo.area_filter(c, {"area": "home"}) is None
assert geo.area_filter(c, {"area": "towns", "towns": [6900, 9700]}) == {(CID, 1), (CID, 2)}

home = {"lat": 32.178, "lon": 34.907}
res = engine.compare(c, [{"key": BAR, "qty": 1}], {"home": home, "area": "towns", "towns": [6900, 9700]})
ids = {b["store_id"] for ch in res["chains"] for b in ch["in_store"]["branches"]}
assert ids == {1, 2}, ids  # Ra'anana's cheaper branch is outside my area
res = engine.compare(c, [{"key": BAR, "qty": 1}], {"home": None, "area": "towns", "towns": [8700]})
ids = {b["store_id"] for ch in res["chains"] for b in ch["in_store"]["branches"]}
assert ids == {3}, ids
print("ok")
