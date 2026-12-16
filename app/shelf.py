"""Shelf signs and receipts (this fork): "check at the till".

You see a deal on a shelf sign, photograph it, and the app keeps it on the household's "check at the till" list with
the photo. Claude reads the sign (product, price, deal terms, dates); you confirm the numbers before saving. The app
says at once whether the chain's own published files list the same deal at your branches. After shopping you
photograph the receipt: Claude reads its lines and says which line is which saved sign, and the app works out what the
sign's terms should have cost for the quantity bought. A line that cost more is marked, with the sign's photo.

The sign, not the price file, is what binds the store at the till (Consumer Protection Law, section 17B), so the photo
is kept as it was taken. Everything here lives in user.db and the data folder's `shelf/` photos: nothing leaves the
computer except the photos sent to Claude to be read."""
import json
import math
import os
import re
import statistics
import time
import uuid

from . import db as dbmod
from . import engine, trust
from .chains import BRAND_HE, chain_name

SCHEMA = """
CREATE TABLE IF NOT EXISTS u.shelf_checks(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, created INTEGER,
  chain_id TEXT, chain_label TEXT, key TEXT, name TEXT,
  regular REAL, units REAL, total REAL, promo_text TEXT, valid_from TEXT, valid_to TEXT, club INTEGER,
  photo TEXT, status TEXT DEFAULT 'open', receipt_id INTEGER, result TEXT);
CREATE INDEX IF NOT EXISTS u.shelf_checks_user ON shelf_checks(user_id, status);
CREATE TABLE IF NOT EXISTS u.receipts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, created INTEGER, chain_label TEXT, store TEXT, day TEXT,
  total REAL, photos TEXT, lines TEXT);
-- every photo kept, and whose: a sign's photo is shown before the sign is saved
CREATE TABLE IF NOT EXISTS u.shelf_photos(name TEXT PRIMARY KEY, user_id INTEGER, created INTEGER);
"""
STATUSES = ("open", "ok", "overcharged", "short", "dismissed")
PHOTO_RE = re.compile(r"[0-9a-f]{32}\.(jpg|png|webp|gif)")
EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
MEDIA = {v: k for k, v in EXT.items()}
TOLERANCE = 0.05  # agorot of rounding on a receipt are not an overcharge
_ready = set()


def ensure(c):
    if id(c) not in _ready:
        c.executescript(SCHEMA)
        _ready.add(id(c))


def photo_dir():
    d = os.environ.get("SAL_SHELF_DIR") or os.path.join(os.path.dirname(os.path.abspath(dbmod.DB_PATH)), "shelf")
    os.makedirs(d, exist_ok=True)
    return d


def save_photo(c, user_id, media, raw):
    ensure(c)
    name = f"{uuid.uuid4().hex}.{EXT[media]}"
    with open(os.path.join(photo_dir(), name), "wb") as f:
        f.write(raw)
    c.execute("INSERT INTO shelf_photos VALUES(?,?,?)", (name, user_id, int(time.time())))
    c.commit()
    return name


def owns(c, user_id, name):
    ensure(c)
    return bool(PHOTO_RE.fullmatch(name or "")) and bool(
        c.execute("SELECT 1 FROM shelf_photos WHERE name=? AND user_id=?", (name, user_id)).fetchone())


def photo_file(c, user_id, name):
    """(path, media type) of a photo this account saved, else None."""
    if not PHOTO_RE.fullmatch(name or ""):
        return None
    mine = owns(c, user_id, name)
    path = os.path.join(photo_dir(), name)
    if not mine or not os.path.exists(path):
        return None
    return path, MEDIA[name.rsplit(".", 1)[1]]


def _num(v, lo=0.0, hi=100000.0):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v, 2) if math.isfinite(v) and lo < v <= hi else None


def _text(v, n=200):
    return " ".join(str(v or "").split())[:n]


def _day(v):
    v = str(v or "").strip()
    return v if re.fullmatch(r"\d{4}-\d{2}-\d{2}", v) else ""


# ---------------------------------------------------------------- chains in your area
def area_chains(c, near):
    """[{id, name, name_he, branches}] for the chains with branches in your area (near: {(chain, store): km})."""
    count = {}
    for ch, _ in near or {}:
        count[ch] = count.get(ch, 0) + 1
    he = {r[0]: r[1] for r in c.execute("SELECT chain_id, name_he FROM chains")}
    out = []
    for ch, n in count.items():
        name = chain_name(ch, he.get(ch))
        out.append({"id": ch, "name": name, "name_he": BRAND_HE.get(name, he.get(ch) or name), "branches": n})
    return sorted(out, key=lambda x: (-x["branches"], x["name"]))


def _fold(s):
    return re.sub(r"[\s\-'\"״׳.]", "", (s or "").lower())


def guess_chain(text, chains):
    """The chain whose name the sign or receipt shows ("שופרסל דיל" -> Shufersal), among the area's chains."""
    t = _fold(text)
    if not t:
        return None
    for ch in chains:
        for n in (ch["name_he"], ch["name"]):
            f = _fold(n)
            if f and (f in t or t in f):
                return ch["id"]
    return None


# ---------------------------------------------------------------- what the chain's own files say
def _now():
    return int(time.strftime("%Y%m%d%H%M"))


def published(c, key, chain_id, near, units, total, regular):
    """What the chain's own price and promotion files say about this product at your branches, against the sign.

    state: "match"     a deal (or shelf price) with the sign's terms is published at one of your branches
           "different" the files list the product, but not at the sign's price or terms
           "missing"   the sign shows a deal, and no deal for this product is published at your branches
           "not_listed" the chain's files don't list this product at your branches
           "unknown"   no product or chain picked, or no branch of the chain in your area"""
    if not key or ":" in key and not key.startswith(f"{chain_id}:"):
        return {"state": "unknown", "why": "product"}
    stores = sorted(s for ch, s in (near or {}) if ch == chain_id)
    if not chain_id or not stores:
        return {"state": "unknown", "why": "chain"}
    ph = ",".join("?" * len(stores))
    prices = {r[0]: r[1] for r in c.execute(
        f"SELECT store_id, price FROM prices WHERE key=? AND chain_id=? AND store_id IN ({ph}) AND price > ?",
        (key, chain_id, *stores, 0.10))}  # ₪0.10 or less is a placeholder price
    if not prices:
        return {"state": "not_listed", "branches": len(stores)}
    shelf = statistics.median(prices.values())
    now = _now()
    rows = c.execute(
        f"""SELECT p.store_id, p.description, p.min_qty, p.discounted_price, p.discount_rate, p.club_only, p.max_qty,
                   p.remarks, p.end_ts FROM promo_items i JOIN promos p
              ON p.chain_id=i.chain_id AND p.store_id=i.store_id AND p.promo_id=i.promo_id
            WHERE i.key=? AND i.chain_id=? AND i.store_id IN ({ph})
              AND (p.start_ts IS NULL OR p.start_ts <= ?) AND (p.end_ts IS NULL OR p.end_ts >= ?)""",
        (key, chain_id, *stores, now, now)).fetchall()
    deals = {}
    for r in rows:
        k = (r["description"], r["min_qty"], r["discounted_price"])
        if k in deals:
            deals[k]["branches"] += 1
            continue
        price = prices.get(r["store_id"], shelf)
        terms = trust.promo_terms(r["description"], r["min_qty"], r["discounted_price"], r["discount_rate"],
                                  r["remarks"] or "", club=True, price=price)
        n = engine.deal_units(terms) if terms else max(1, int(round(float(r["min_qty"] or 1))))
        cost = trust.cost_with(price, n, terms) if terms else None
        dp = float(r["discounted_price"] or 0)
        # read as the file's terms when confirmed; else the file's own numbers, either way a chain may mean them
        totals = [round(cost, 2)] if cost is not None else [x for x in {round(dp, 2), round(dp * n, 2)} if x > 0]
        end = r["end_ts"]
        deals[k] = {"description": (r["description"] or "").strip(), "units": n, "totals": totals,
                    "club": bool(r["club_only"]) or "מועדון" in (r["description"] or ""), "branches": 1,
                    "until": f"{str(end)[:4]}-{str(end)[4:6]}-{str(end)[6:8]}" if end else ""}
    deals = sorted(deals.values(), key=lambda d: -d["branches"])
    out = {"branches": len(prices), "shelf_min": round(min(prices.values()), 2), "shelf_max": round(max(prices.values()), 2),
           "deals": deals[:6]}
    n = max(1, int(round(units or 1)))
    if not total:
        return {**out, "state": "unknown", "why": "price"}
    sign_deal = n > 1 or (regular and total < regular - 0.005)
    same = lambda a, b: abs(a - b) <= 0.011 * max(1, n)
    if sign_deal:
        hit = any(d["units"] == n and any(same(t, total) for t in d["totals"]) for d in deals) or \
            (n == 1 and any(abs(p - total) <= 0.011 for p in prices.values()))
        return {**out, "state": "match" if hit else ("different" if deals else "missing")}
    hit = any(abs(p - total) <= 0.011 for p in prices.values()) or \
        any(d["units"] == 1 and any(same(t, total) for t in d["totals"]) for d in deals)
    return {**out, "state": "match" if hit else "different"}


# ---------------------------------------------------------------- saved signs
COLS = ("id", "created", "chain_id", "chain_label", "key", "name", "regular", "units", "total", "promo_text",
        "valid_from", "valid_to", "club", "photo", "status", "receipt_id", "result")


def clean_sign(body):
    """The fields the user confirmed, checked."""
    units = _num(body.get("units"), 0, 99) or 1
    return {"chain_id": _text(body.get("chain_id"), 20) or None, "chain_label": _text(body.get("chain_label"), 40),
            "key": _text(body.get("key"), 40) or None, "name": _text(body.get("name"), 120),
            "regular": _num(body.get("regular")), "units": float(int(units)) if units >= 1 else units,
            "total": _num(body.get("total")), "promo_text": _text(body.get("promo_text"), 160),
            "valid_from": _day(body.get("valid_from")), "valid_to": _day(body.get("valid_to")),
            "club": 1 if body.get("club") else 0}


def add(c, user_id, sign, photo):
    ensure(c)
    cur = c.execute(
        """INSERT INTO shelf_checks(user_id, created, chain_id, chain_label, key, name, regular, units, total,
           promo_text, valid_from, valid_to, club, photo, status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'open')""",
        (user_id, int(time.time()), sign["chain_id"], sign["chain_label"], sign["key"], sign["name"], sign["regular"],
         sign["units"], sign["total"], sign["promo_text"], sign["valid_from"], sign["valid_to"], sign["club"], photo))
    c.commit()
    return cur.lastrowid


def get(c, user_id, check_id):
    ensure(c)
    r = c.execute(f"SELECT {','.join(COLS)} FROM shelf_checks WHERE user_id=? AND id=?", (user_id, check_id)).fetchone()
    return _row(r) if r else None


def _row(r):
    d = dict(zip(COLS, tuple(r)))
    d["result"] = json.loads(d["result"]) if d["result"] else None
    return d


def listing(c, user_id, days=60):
    """Open signs (newest first), then the checked ones of the last `days`, and the receipts."""
    ensure(c)
    since = int(time.time()) - days * 86400
    rows = [_row(r) for r in c.execute(
        f"""SELECT {','.join(COLS)} FROM shelf_checks WHERE user_id=? AND (status='open' OR created >= ?)
            ORDER BY status != 'open', created DESC LIMIT 300""", (user_id, since))]
    receipts = [dict(r) for r in c.execute(
        """SELECT id, created, chain_label, store, day, total FROM receipts WHERE user_id=? AND created >= ?
           ORDER BY created DESC LIMIT 30""", (user_id, since))]
    return rows, receipts


def set_status(c, user_id, check_id, status):
    ensure(c)
    if status not in STATUSES:
        raise ValueError("bad status")
    n = c.execute("UPDATE shelf_checks SET status=? WHERE user_id=? AND id=?", (status, user_id, check_id)).rowcount
    c.commit()
    return n


def remove(c, user_id, check_id):
    ensure(c)
    r = c.execute("SELECT photo FROM shelf_checks WHERE user_id=? AND id=?", (user_id, check_id)).fetchone()
    if not r:
        return False
    c.execute("DELETE FROM shelf_checks WHERE user_id=? AND id=?", (user_id, check_id))
    c.execute("DELETE FROM shelf_photos WHERE user_id=? AND name=?", (user_id, r[0]))
    c.commit()
    if r[0] and PHOTO_RE.fullmatch(r[0]):
        try:
            os.remove(os.path.join(photo_dir(), r[0]))
        except OSError:
            pass
    return True


# ---------------------------------------------------------------- the receipt
def expected(check, qty, shelf=None):
    """What `qty` units should cost under the sign: (cost, reached) where reached = the quantity reached the deal.
    None when it can't be worked out (no price on the sign, or units left over at an unknown regular price)."""
    total, n = check.get("total"), check.get("units") or 1
    regular = check.get("regular") or shelf
    if not total or not qty or qty <= 0:
        return None
    if n <= 1:
        return round(qty * total, 2), True
    bundles = math.floor(qty / n + 1e-9)
    rest = qty - bundles * n
    if rest > 1e-9 and not regular:
        return None
    return round(bundles * total + rest * (regular or 0), 2), bundles > 0


def verdict(check, qty, paid, shelf=None):
    """{state, expected, paid, diff}: state "ok", "overcharged" (paid more than the sign's terms), "short" (fewer
    units than the deal needs: the deal didn't apply), or "unknown"."""
    if paid is None or qty is None:
        return {"state": "unknown"}
    e = expected(check, qty, shelf)
    if e is None:
        return {"state": "unknown", "paid": paid, "qty": qty}
    cost, reached = e
    diff = round(paid - cost, 2)
    state = "overcharged" if diff > TOLERANCE else "ok"
    if not reached and state == "ok":
        state = "short"
    return {"state": state, "expected": cost, "paid": round(paid, 2), "qty": qty, "diff": diff}


def apply_receipt(c, user_id, read, photos, open_checks, shelf_of=lambda check: None):
    """Save the receipt Claude read and the result for each saved sign it found on it. Returns {receipt_id, results}."""
    ensure(c)
    cur = c.execute(
        "INSERT INTO receipts(user_id, created, chain_label, store, day, total, photos, lines) VALUES(?,?,?,?,?,?,?,?)",
        (user_id, int(time.time()), read.get("chain", ""), read.get("store", ""), read.get("date", ""),
         read.get("total"), ",".join(photos), json.dumps(read.get("lines") or [], ensure_ascii=False)))
    rid = cur.lastrowid
    by = {ch["id"]: ch for ch in open_checks}
    results = []
    for m in read.get("matches") or []:
        ch = by.pop(m.get("check_id"), None)
        if ch is None:
            continue
        v = verdict(ch, m.get("qty"), m.get("paid"), shelf_of(ch))
        v.update(line=m.get("line_text", ""), check_id=ch["id"], name=ch["name"])
        if v["state"] != "unknown":
            c.execute("UPDATE shelf_checks SET status=?, receipt_id=?, result=? WHERE id=? AND user_id=?",
                      (v["state"], rid, json.dumps(v, ensure_ascii=False), ch["id"], user_id))
        results.append(v)
    c.commit()
    return {"receipt_id": rid, "results": results, "not_found": [{"check_id": ch["id"], "name": ch["name"]} for ch in by.values()]}
