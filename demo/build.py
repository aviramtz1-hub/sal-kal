"""Builds the no-install demo: the app's own pages with a stand-in server (mock.js) and made-up prices.
python3 demo/build.py <out folder>  -> index.html + static/, to publish as a private page or open from any web server."""
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).parent
SRC, OUT = HERE.parent / "app/static", Path(sys.argv[1])
S = OUT / "static"
S.mkdir(parents=True, exist_ok=True)
for d in ("cat", "fonts"):
    shutil.copytree(SRC / d, S / d, dirs_exist_ok=True)
(S / "fonts/OFL.txt").rename(S / "fonts/OFL-license.txt")
for f in ("styles.css", "i18n.js", "ux.js", "app.js", "find.js", "account.js"):
    shutil.copy(SRC / f, S / f)
shelf, line = (SRC / "shelf.js").read_text(), "'/api/shelf/photo/' + encodeURIComponent(name)"
assert line in shelf
(S / "shelf.js").write_text(shelf.replace(line, "DEMO.photo(name)"))
for f in ("mock.js", "after.js", "demo.css"):
    shutil.copy(HERE / f, S / f)
css = (S / "fonts/fonts.css").read_text()
(S / "fonts/fonts.css").write_text(css.replace("/static/fonts/", ""))
h = (SRC / "index.html").read_text()
h = re.sub(r'<link rel="(manifest|apple-touch-icon)"[^>]*>\n|<link rel="icon" type[^>]*>\n|<script src="/static/(usage|scan|pwa)\.js"></script>\n', "", h)
h = h.replace("<title>Sal-Kal</title>", '<title>סל קל: הדגמה</title>\n<meta name="claude:search" content="A phone demo of a Hebrew '
              'supermarket price comparison app with made-up sample prices: search products, fill a cart, see which chain is cheapest, '
              'and check a shelf sign against the receipt.">')
h = h.replace('<script src="/static/i18n.js">', '<script src="static/mock.js"></script>\n<script src="/static/i18n.js">')
h = h.replace('<script src="/static/account.js">', '<script src="static/after.js"></script>\n<script src="/static/account.js">')
h = h.replace('<link rel="stylesheet" href="/static/styles.css">', '<link rel="stylesheet" href="/static/styles.css">\n<link rel="stylesheet" href="static/demo.css">')
h = h.replace('<header class="top">', '<div class="demo-bar" lang="he" dir="rtl">הדגמה: המחירים, המבצעים והסניפים לא אמיתיים</div>\n<header class="top">')
h = h.replace('"/static/', '"static/').replace(', viewport-fit=cover', '')
(OUT / "index.html").write_text(h)
# the tab's name stays the demo's
i = (S / "i18n.js").read_text()
assert "document.title = t('Sal-Kal');" in i
(S / "i18n.js").write_text(i.replace("document.title = t('Sal-Kal');", ""))
