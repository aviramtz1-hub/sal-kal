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
    if not _take():
        raise AIError("daily limit reached")
    try:
        r = _get_client().messages.create(
            model=MODEL, max_tokens=2000, system=SYSTEM,
            messages=[{"role": "user", "content": content}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
        )
    except Exception as e:  # network, key, rate limit: the user just sees that it didn't work
        raise AIError("service error: " + type(e).__name__) from None
    if r.stop_reason == "refusal":
        raise AIError("refused")
    txt = next((b.text for b in r.content if getattr(b, "type", "") == "text"), "")
    try:
        return clean(json.loads(txt))
    except (ValueError, AttributeError):
        raise AIError("unreadable answer") from None
