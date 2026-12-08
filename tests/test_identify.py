"""Run: .venv/bin/python tests/test_identify.py
Photo and plain-words search (this fork): off without an API key; the request is checked before it costs anything;
Claude's answer is trimmed to what the app can use; a daily cap. Claude itself is replaced by a stub here."""
import base64
import json
import os
import sys
import tempfile
from types import SimpleNamespace as NS

TMP = tempfile.mkdtemp(prefix="sal-ai-")
os.environ["BASKET_DB"] = os.path.join(TMP, "basket.db")
os.environ["BASKET_USER_DB"] = os.path.join(TMP, "user.db")
os.environ.pop("ANTHROPIC_API_KEY", None)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from fastapi import HTTPException  # noqa: E402
from app import ai, auth, db as dbmod, server  # noqa: E402

calls = []


class Stub:
    answer = {"queries": ["חלב תנובה 3%", "חלב תנובה 3%", "  חלב   1 ליטר ", "a", "b"], "barcode": "7290-004131074", "label": "חלב"}
    stop = "end_turn"

    def __init__(self):
        self.messages = self

    def create(self, **kw):
        calls.append(kw)
        return NS(stop_reason=Stub.stop, content=[NS(type="text", text=json.dumps(Stub.answer))])


req = NS(headers={})
c = dbmod.connect(os.environ["BASKET_DB"])
server.con = lambda: c
server._user.set(auth.user_row(c, 1))

# off without a key: the endpoint says so, and Claude is never called
assert server.ai_status() == {"on": False}
try:
    server.identify(req, {"text": "חלב"})
    raise AssertionError("should be off")
except HTTPException as e:
    assert e.status_code == 404

os.environ["ANTHROPIC_API_KEY"] = "test"
ai._client = Stub()
assert server.ai_status() == {"on": True}

# words: the answer is trimmed (duplicates, spaces, at most three) and the barcode kept as digits
r = server.identify(req, {"text": "  חלב   תנובה "})
assert r == {"queries": ["חלב תנובה 3%", "חלב 1 ליטר", "a"], "barcode": "7290004131074", "label": "חלב"}, r
kw = calls[-1]
assert kw["model"] == ai.MODEL and kw["output_config"]["format"]["type"] == "json_schema"
assert kw["messages"][0]["content"] == [{"type": "text", "text": "חלב תנובה"}]

# a photo: sent as an image block, with a question when no words came with it
png = "data:image/png;base64," + base64.b64encode(b"\x89PNG fake").decode()
server.identify(req, {"image": png})
blocks = calls[-1]["messages"][0]["content"]
assert blocks[0]["type"] == "image" and blocks[0]["source"]["media_type"] == "image/png" and blocks[1]["type"] == "text"

# bad requests are refused before they cost anything
n = len(calls)
for body in ({}, {"text": ""}, {"image": "data:text/html;base64,PGI+"}, {"image": "data:image/png;base64,!!!"},
             {"image": "http://example.com/x.png"}, {"text": 5}):
    try:
        server.identify(req, body)
        raise AssertionError(body)
    except HTTPException as e:
        assert e.status_code == 400, (body, e.status_code)
assert len(calls) == n
try:
    server.identify(NS(headers={"content-length": str(server.AI_MAX_BODY + 1)}), {"text": "x"})
    raise AssertionError("too large")
except HTTPException as e:
    assert e.status_code == 413

# a barcode that isn't one is dropped; a refusal is an error, not an empty answer
Stub.answer = {"queries": [], "barcode": "12", "label": ""}
assert server.identify(req, {"text": "x"})["barcode"] == ""
Stub.stop = "refusal"
try:
    server.identify(req, {"text": "x"})
    raise AssertionError("refusal")
except HTTPException as e:
    assert e.status_code == 502
Stub.stop = "end_turn"

# the daily cap
ai.DAILY = len(calls) + 1
server.identify(req, {"text": "x"})
try:
    server.identify(req, {"text": "x"})
    raise AssertionError("cap")
except HTTPException as e:
    assert e.status_code == 429
print("ok")
