"""Find a product from a photo or from words in plain Hebrew (this fork), with Claude.

Claude turns what it sees or reads into short search words the way they appear on Israeli shelf labels (and the
barcode, when its digits show in the photo); the app's own search then finds the products and prices. Off unless
ANTHROPIC_API_KEY is set. PRICE_AI_MODEL picks the model (default claude-opus-5-5; claude-haiku-5-5 costs less).
PRICE_AI_DAILY caps the requests a day (default 200), so a bug or a stranger can't run up the bill."""
import base64
import binascii
import json
import os
import threading
import time

MODEL = os.environ.get("PRICE_AI_MODEL", "claude-opus-5-5")
DAILY = int(os.environ.get("PRICE_AI_DAILY", "200"))
MAX_IMAGE = 4 * 1024 * 1024  # bytes after decoding; the app sends a ~1024px JPEG, far smaller
MAX_TEXT = 300
MAX_IMAGES = 3  # a long receipt, photographed in parts
MEDIA = {"image/jpeg", "image/png", "image/webp", "image/gif"}

SYSTEM = """You help a household in Israel find grocery products in the price lists that Israeli supermarket chains \
publish. Product names there are short Hebrew shelf names, like "חלב תנובה 3% 1 ליטר", "במבה אסם 80 גרם" or \
"נייר טואלט לילי 32 גלילים".

Given a photo of a product or a request in words, answer with:
- queries: one to three short Hebrew searches, best first, each 1 to 4 words: the kind of product, then the brand, \
then the size when you know it (e.g. "חלב תנובה 3%", "שמן זית יד מרדכי"). Use the Hebrew words a label would use, \
even when the request is in English. For a vague request ("something to clean the floor") give the product kinds \
that fit ("נוזל רצפות", "סבון רצפה").
- barcode: the barcode's digits only when you can read all of them in the photo, otherwise an empty string.
- label: a short Hebrew name for what you understood, to show the user."""

SCHEMA = {
    "type": "object",
    "properties": {
        "queries": {"type": "array", "items": {"type": "string"}},
        "barcode": {"type": "string"},
        "label": {"type": "string"},
    },
    "required": ["queries", "barcode", "label"],
    "additionalProperties": False,
}

_client = None
_lock = threading.Lock()
_day, _count = "", 0


def enabled():
    return bool(os.environ.get("ANTHROPIC_API_KEY"))


def _take():
    """Count one request against today's cap; False once it is used up."""
    global _day, _count
    with _lock:
        today = time.strftime("%Y-%m-%d")
        if today != _day:
            _day, _count = today, 0
        if _count >= DAILY:
            return False
        _count += 1
        return True


def _get_client():
    global _client
    if _client is None:
        import anthropic  # only needed when the feature is on
        _client = anthropic.Anthropic(timeout=60.0, max_retries=2)
    return _client


class AIError(Exception):
    pass


def parse_image(data_url):
    """'data:image/jpeg;base64,...' -> (media_type, base64 text), checked."""
    if not isinstance(data_url, str) or not data_url.startswith("data:") or ";base64," not in data_url:
        raise AIError("bad image")
    head, b64 = data_url[5:].split(";base64,", 1)
    if head not in MEDIA:
        raise AIError("unsupported image type")
    try:
        raw = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise AIError("bad image") from None
    if not raw or len(raw) > MAX_IMAGE:
        raise AIError("image too large")
    return head, b64


def clean(out):
    """Keep only what the app can use: a few short queries, a barcode of digits, a short label."""
    qs = []
    for q in out.get("queries") or []:
        q = " ".join(str(q).split())[:60]
        if q and q not in qs:
            qs.append(q)
    code = "".join(ch for ch in str(out.get("barcode") or "") if ch.isdigit())
    return {"queries": qs[:3], "barcode": code if 8 <= len(code) <= 14 else "",
            "label": " ".join(str(out.get("label") or "").split())[:80]}


def identify(text=None, image=None):
    """{queries, barcode, label} for a photo (data URL) and/or words. Raises AIError with a short reason."""
    if not enabled():
        raise AIError("off")
    text = " ".join(str(text or "").split())[:MAX_TEXT]
    content = []
    if image:
        media, b64 = parse_image(image)
        content.append({"type": "image", "source": {"type": "base64", "media_type": media, "data": b64}})
    if text:
        content.append({"type": "text", "text": text})
    elif image:
        content.append({"type": "text", "text": "What product is this?"})
    if not content:
        raise AIError("nothing to identify")
    return clean(_ask(SYSTEM, content, SCHEMA))


def _ask(system, content, schema, max_tokens=2000, effort="low"):
    """One request to Claude with a JSON answer in `schema`, counted against the daily cap."""
    if not _take():
        raise AIError("daily limit reached")
    try:
        r = _get_client().messages.create(
            model=MODEL, max_tokens=max_tokens, system=system,
            messages=[{"role": "user", "content": content}],
            output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
        )
    except Exception as e:  # network, key, rate limit: the user just sees that it didn't work
        raise AIError("service error: " + type(e).__name__) from None
    if r.stop_reason == "refusal":
        raise AIError("refused")
    txt = next((b.text for b in r.content if getattr(b, "type", "") == "text"), "")
    try:
        out = json.loads(txt)
    except ValueError:
        raise AIError("unreadable answer") from None
    if not isinstance(out, dict):
        raise AIError("unreadable answer")
    return out


def _images(images):
    if isinstance(images, str):
        images = [images]
    out = []
    for im in (images or [])[:MAX_IMAGES]:
        media, b64 = parse_image(im)
        out.append({"type": "image", "source": {"type": "base64", "media_type": media, "data": b64}})
    if not out:
        raise AIError("no image")
    return out


def _f(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return 0.0
    return round(v, 2) if 0 < v < 100000 else 0.0


# ---------------------------------------------------------------- a shelf sign ("check at the till")
SIGN_SYSTEM = """You read photos of price signs on supermarket shelves in Israel, for a shopper who wants to check at the till that the sign's price is what they are charged. Read only what the sign shows; never guess a number.

Answer with:
- chain: the supermarket chain's name if the sign or the photo shows it (logo or text), in Hebrew, else "".
- name: the product as the sign names it (brand, kind, size), in Hebrew.
- barcode: the product's barcode digits only if every digit is readable on the sign, else "".
- regular_price: the regular price of one unit, in shekels, if the sign shows it, else 0.
- units: how many units the deal is for ("3 ב-20" -> 3; "1+1" -> 2; a plain price or "ב-9.90 ליחידה" -> 1).
- total: what those `units` cost together under the deal, in shekels ("3 ב-20" -> 20; "1+1" at 12.90 each -> 12.90; "השני ב-50%" at 10 -> 15 for units 2). For a sign with no deal, the price of one unit. 0 if no price is readable.
- promo_text: the deal's own wording as on the sign, in Hebrew ("3 ב-20 ₪", "מבצע מועדון 1+1"), or "".
- valid_from, valid_to: the deal's dates as YYYY-MM-DD when the sign shows them (Israeli signs write day/month/year), else "".
- club_only: true when the sign says the deal is for club members ("מועדון", "לחברי מועדון").
- queries: one to three short Hebrew searches to find the product in price lists: kind, brand, size (e.g. "חלב תנובה 3%")."""

SIGN_SCHEMA = {
    "type": "object",
    "properties": {
        "chain": {"type": "string"}, "name": {"type": "string"}, "barcode": {"type": "string"},
        "regular_price": {"type": "number"}, "units": {"type": "integer"}, "total": {"type": "number"},
        "promo_text": {"type": "string"}, "valid_from": {"type": "string"}, "valid_to": {"type": "string"},
        "club_only": {"type": "boolean"}, "queries": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["chain", "name", "barcode", "regular_price", "units", "total", "promo_text", "valid_from",
                 "valid_to", "club_only", "queries"],
    "additionalProperties": False,
}


def read_sign(image):
    """What a shelf sign says: {chain, name, barcode, regular_price, units, total, promo_text, valid_from, valid_to,
    club_only, queries}. Numbers the sign doesn't show are 0."""
    if not enabled():
        raise AIError("off")
    out = _ask(SIGN_SYSTEM, _images(image) + [{"type": "text", "text": "Read this shelf sign."}], SIGN_SCHEMA)
    base = clean({"queries": out.get("queries"), "barcode": out.get("barcode"), "label": out.get("name")})
    day = lambda v: v if isinstance(v, str) and len(v) == 10 and v[4] == "-" and v[7] == "-" else ""
    try:
        units = max(1, min(99, int(out.get("units") or 1)))
    except (TypeError, ValueError):
        units = 1
    return {"chain": " ".join(str(out.get("chain") or "").split())[:40], "name": base["label"],
            "barcode": base["barcode"], "queries": base["queries"], "regular_price": _f(out.get("regular_price")),
            "units": units, "total": _f(out.get("total")),
            "promo_text": " ".join(str(out.get("promo_text") or "").split())[:160],
            "valid_from": day(out.get("valid_from")), "valid_to": day(out.get("valid_to")),
            "club_only": bool(out.get("club_only"))}


# ---------------------------------------------------------------- a receipt, against the saved signs
RECEIPT_SYSTEM = """You read photos of Israeli supermarket receipts (one receipt, maybe photographed in parts, top first), for a shopper who saved photos of shelf signs and wants to know whether the till charged the sign's price.

Answer with:
- chain, store: the chain's and the branch's name as printed, in Hebrew ("" if not shown).
- date: the purchase date as YYYY-MM-DD ("" if not readable).
- total: the receipt's total to pay, in shekels (0 if not readable).
- lines: every product line, in order: name as printed, barcode digits if printed (else ""), qty (units, or kg for weighed items), paid = what was finally paid for that line in shekels, AFTER any discount lines that belong to it (receipts print discounts such as "הנחה", "מבצע" or negative amounts under the product; a deal over several units may print one discount for all of them: split nothing, put the whole discount on that product).
- matches: for each saved sign in the list you are given, if the receipt has that product: check_id, line_text (the receipt line's name as printed), qty (all units of that product on the receipt together) and paid (what they cost together after their discounts). Leave a sign out when you are not sure the product is on the receipt. Never guess a number you can't read: leave that sign out."""

RECEIPT_SCHEMA = {
    "type": "object",
    "properties": {
        "chain": {"type": "string"}, "store": {"type": "string"}, "date": {"type": "string"},
        "total": {"type": "number"},
        "lines": {"type": "array", "items": {
            "type": "object",
            "properties": {"name": {"type": "string"}, "barcode": {"type": "string"}, "qty": {"type": "number"},
                           "paid": {"type": "number"}},
            "required": ["name", "barcode", "qty", "paid"], "additionalProperties": False}},
        "matches": {"type": "array", "items": {
            "type": "object",
            "properties": {"check_id": {"type": "integer"}, "line_text": {"type": "string"},
                           "qty": {"type": "number"}, "paid": {"type": "number"}},
            "required": ["check_id", "line_text", "qty", "paid"], "additionalProperties": False}},
    },
    "required": ["chain", "store", "date", "total", "lines", "matches"],
    "additionalProperties": False,
}


def read_receipt(images, checks):
    """A receipt's lines, and which line is each saved sign: {chain, store, date, total, lines, matches}.
    checks: [{id, name, key, promo_text}] the household saved and hasn't checked yet."""
    if not enabled():
        raise AIError("off")
    signs = "\n".join(f"- check_id {c['id']}: {c['name']}" + (f" (barcode {c['key']})" if c.get("key") and c["key"].isdigit() else "")
                       + (f", sign: {c['promo_text']}" if c.get("promo_text") else "") for c in checks[:60])
    text = "Saved signs:\n" + (signs or "(none)")
    out = _ask(RECEIPT_SYSTEM, _images(images) + [{"type": "text", "text": text}], RECEIPT_SCHEMA,
               max_tokens=8000, effort="medium")
    s = lambda v, n: " ".join(str(v or "").split())[:n]
    num = lambda v: (round(float(v), 3) if isinstance(v, (int, float)) and 0 <= v < 100000 else None)
    ids = {c["id"] for c in checks}
    lines = [{"name": s(x.get("name"), 80), "barcode": "".join(ch for ch in str(x.get("barcode") or "") if ch.isdigit())[:14],
              "qty": num(x.get("qty")), "paid": num(x.get("paid"))}
             for x in (out.get("lines") or [])[:200] if isinstance(x, dict)]
    matches = [{"check_id": x.get("check_id"), "line_text": s(x.get("line_text"), 80), "qty": num(x.get("qty")),
                "paid": num(x.get("paid"))}
               for x in (out.get("matches") or []) if isinstance(x, dict) and x.get("check_id") in ids]
    date = out.get("date") if isinstance(out.get("date"), str) and len(out.get("date")) == 10 else ""
    return {"chain": s(out.get("chain"), 40), "store": s(out.get("store"), 60), "date": date,
            "total": num(out.get("total")), "lines": lines, "matches": matches}
