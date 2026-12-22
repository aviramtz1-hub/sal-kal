'use strict';
// The demo's stand-in for the server: answers the app's own /api calls in the browser, from made-up sample data.
// Every price, deal, branch and history point here is invented. Loaded before the app's scripts (see build.py).
const Usage = new Proxy({ ids: () => '', stayed: (say, back) => back ? back() : say() }, { get: (o, k) => o[k] || (() => {}) });
const DEMO = (() => {
  const CHAINS = [  // id, name (as app/chains.py), price level, delivery fee, branches [id, town, km from the centre]
    ['7290058140886', 'Rami Levy', 0.95, 35.9, [[1, 6900, 1.6], [2, 9700, 4.1]]],
    ['7290103152017', 'Osher Ad', 0.93, null, [[1, 9700, 4.8]]],
    ['7290803800003', 'Yohananof', 0.97, null, [[1, 6900, 2.2]]],
    ['7290696200003', 'Victory', 1.01, 35.9, [[1, 6900, 0.8], [2, 9700, 3.6]]],
    ['7290055700007', 'Carrefour', 1.04, 29.9, [[1, 6900, 1.1], [2, 8700, 5.2]]],
    ['7290027600007', 'Shufersal', 1.06, 35.9, [[1, 6900, 0.6], [2, 6900, 1.9], [3, 9700, 3.3], [4, 8700, 4.9]]],
    ['7290873255550', 'Tiv Taam', 1.14, 29.9, [[1, 9700, 4.4]]],
    ['7290172900007', 'Super-Pharm', 1.09, null, [[1, 6900, 0.7], [2, 9700, 3.9]]],
  ].map(([id, name, f, fee, br]) => ({ id, name, f, fee, br }));
  const TOWNS = { 6900: ['כפר סבא', 32.1773, 34.9075], 9700: ['הוד השרון', 32.1562, 34.893], 8700: ['רעננה', 32.1848, 34.8713] };
  const CATS = [['dairy', 'Dairy & eggs', 'חלב וביצים', '#E8EFF8'], ['bakery', 'Bakery', 'לחם ומאפים', '#F5E9D8'],
    ['meat', 'Meat, chicken & fish', 'בשר, עוף ודגים', '#F7E3E0'], ['pantry', 'Pantry', 'מזווה ובישול', '#F3EED9'],
    ['breakfast', 'Coffee, tea & breakfast', 'קפה, תה וארוחת בוקר', '#EFE5DC'], ['snacks', 'Snacks & sweets', 'חטיפים ומתוקים', '#F4E4EC'],
    ['drinks', 'Drinks', 'משקאות', '#E0F0F1'], ['frozen', 'Frozen', 'קפואים', '#E6ECF8'],
    ['cleaning', 'Cleaning & home', 'ניקיון ובית', '#E4F0EA'], ['personal', 'Personal care', 'טיפוח והיגיינה', '#ECE6F5'],
    ['baby', 'Baby', 'תינוקות', '#FBEBDD']];
  const P = [  // category, picture, name, maker, size, base price
    ['dairy', '🥛', 'חלב תנובה 3% 1 ליטר', 'תנובה', '1 L', 7.1], ['dairy', '🥛', 'חלב טרה 3% 1 ליטר', 'טרה', '1 L', 7.1],
    ['dairy', '🧀', "קוטג' תנובה 5% 250 גרם", 'תנובה', '250 g', 6.4], ['dairy', '🧀', 'גבינה לבנה 5% 250 גרם', 'תנובה', '250 g', 5.6],
    ['dairy', '🧀', 'גבינה צהובה עמק 28% 200 גרם', 'תנובה', '200 g', 14.9], ['dairy', '🥚', 'ביצים L 12 יחידות', '', null, 14.2],
    ['dairy', '🍶', 'יוגורט דנונה 3% 200 גרם', 'שטראוס', '200 g', 4.2], ['dairy', '🧈', 'חמאה 200 גרם', 'תנובה', '200 g', 9.9],
    ['bakery', '🍞', 'לחם אחיד פרוס 750 גרם', "אנג'ל", '750 g', 8.1], ['bakery', '🫓', 'פיתות 10 יחידות', 'ברמן', null, 11.9],
    ['bakery', '🥖', 'לחמניות המבורגר 6 יחידות', 'ברמן', null, 13.9],
    ['meat', '🍗', 'חזה עוף טרי ארוז 1 ק"ג', '', '1 kg', 36.9], ['meat', '🥩', 'בשר טחון טרי 500 גרם', '', '500 g', 34.9],
    ['meat', '🌭', 'נקניקיות עוף 400 גרם', 'זוגלובק', '400 g', 17.9],
    ['pantry', '🍚', 'אורז פרסי סוגת 1 ק"ג', 'סוגת', '1 kg', 11.9], ['pantry', '🍝', 'פסטה ספגטי אסם 500 גרם', 'אסם', '500 g', 6.5],
    ['pantry', '🌻', 'שמן קנולה 1 ליטר', '', '1 L', 11.5], ['pantry', '🫒', 'שמן זית כתית 750 מ"ל', 'יד מרדכי', '750 ml', 42.9],
    ['pantry', '🥫', 'טונה בשמן 4 יחידות', 'סטארקיסט', null, 24.9], ['pantry', '🍅', 'קטשופ היינץ 750 גרם', 'היינץ', '750 g', 15.9],
    ['pantry', '🥣', 'חומוס אחלה 400 גרם', 'שטראוס', '400 g', 10.9], ['pantry', '🫙', 'טחינה גולמית 500 גרם', 'הנסיך', '500 g', 16.9],
    ['pantry', '🍬', 'סוכר לבן 1 ק"ג', 'סוגת', '1 kg', 5.9],
    ['breakfast', '☕', 'קפה נמס עלית 200 גרם', 'עלית', '200 g', 31.9], ['breakfast', '🥣', 'קורנפלקס תלמה 750 גרם', 'תלמה', '750 g', 20.9],
    ['breakfast', '🍵', 'תה ירוק ויסוצקי 25 שקיקים', 'ויסוצקי', null, 13.5], ['breakfast', '🍫', 'ממרח נוטלה 350 גרם', 'פררו', '350 g', 19.9],
    ['snacks', '🥜', 'במבה אסם 80 גרם', 'אסם', '80 g', 5.5], ['snacks', '🥨', 'ביסלי גריל 70 גרם', 'אסם', '70 g', 5.5],
    ['snacks', '🍫', 'שוקולד פרה חלב 100 גרם', 'עלית', '100 g', 7.2], ['snacks', '🥔', "תפוצ'יפס טבעי 50 גרם", 'עלית', '50 g', 5.2],
    ['snacks', '🍪', 'עוגיות אוראו 176 גרם', 'אוראו', '176 g', 11.9],
    ['drinks', '🥤', 'קוקה קולה 1.5 ליטר', 'קוקה קולה', '1.5 L', 8.2], ['drinks', '💧', 'מים מינרלים 6 בקבוקים', 'נביעות', null, 15.9],
    ['drinks', '🧃', 'מיץ תפוזים 1 ליטר', 'פריגת', '1 L', 12.9], ['drinks', '🍺', 'בירה גולדסטאר שישייה', 'גולדסטאר', null, 36.9],
    ['frozen', '🍕', 'פיצה משפחתית קפואה', '', null, 24.9], ['frozen', '🍨', 'גלידה וניל 1.4 ליטר', 'נסטלה', '1.4 L', 26.9],
    ['frozen', '🫛', 'אפונה קפואה 800 גרם', 'סנפרוסט', '800 g', 15.9],
    ['cleaning', '🧻', 'נייר טואלט לילי 32 גלילים', 'לילי', null, 49.9], ['cleaning', '🧺', "ג'ל כביסה אריאל 2.5 ליטר", 'אריאל', '2.5 L', 46.9],
    ['cleaning', '🧽', 'נוזל כלים פיירי 750 מ"ל', 'פיירי', '750 ml', 13.9], ['cleaning', '🧴', 'אקונומיקה 4 ליטר', 'סנו', '4 L', 16.9],
    ['personal', '🧴', 'שמפו הוואי 700 מ"ל', 'הוואי', '700 ml', 15.9], ['personal', '🪥', 'משחת שיניים קולגייט 100 מ"ל', 'קולגייט', '100 ml', 12.9],
    ['personal', '🧼', 'סבון ידיים נוזלי 500 מ"ל', '', '500 ml', 11.9],
    ['baby', '👶', 'חיתולים האגיס מידה 4', 'האגיס', null, 54.9], ['baby', '🍼', 'מטרנה שלב 2 700 גרם', 'מטרנה', '700 g', 62.9],
    ['baby', '🧻', 'מגבונים לתינוק 3 חבילות', 'האגיס', null, 19.9],
  ].map(([cat, pic, name, manufacturer, size, base], i) => ({ key: String(7299990000001 + i * 13), cat, pic, name, manufacturer, size, base }));
  const by = Object.fromEntries(P.map(p => [p.key, p]));
  const find = s => P.find(p => p.name.includes(s)).key;
  const day = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return d; };
  const p2 = n => String(n).padStart(2, '0');
  const num = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const now = () => { const d = new Date(); return num(d) * 10000 + d.getHours() * 100 + d.getMinutes(); };
  const DEALS = [  // chain, product, units, total, club only, started, ends (days from today)
    ['Shufersal', 'במבה', 3, 12, 0, -2, 9], ['Shufersal', 'קפה נמס', 1, 23.9, 1, -12, 6], ['Shufersal', "קוטג'", 2, 10, 1, -9, 12],
    ['Shufersal', 'נייר טואלט', 1, 36.9, 1, -3, 1], ['Rami Levy', 'שוקולד פרה', 4, 20, 0, -20, 8], ['Rami Levy', "ג'ל כביסה", 1, 32.9, 0, -4, 5],
    ['Rami Levy', 'קוקה קולה', 3, 18, 0, -10, 2], ['Yohananof', 'שמן זית', 1, 29.9, 0, -5, 10], ['Yohananof', 'חזה עוף', 2, 55, 0, -1, 1],
    ['Victory', 'פסטה', 3, 12, 0, -15, 14], ['Victory', 'חיתולים', 2, 79.9, 1, -2, 7], ['Victory', 'טונה', 1, 17.9, 0, -8, 0],
    ['Carrefour', 'קורנפלקס', 1, 13.9, 0, -6, 11], ['Carrefour', 'גלידה', 2, 35, 0, -14, 2], ['Carrefour', 'שמפו', 2, 20, 1, -3, 13],
    ['Super-Pharm', 'שמפו', 1, 8.9, 1, -1, 4], ['Super-Pharm', 'משחת שיניים', 2, 15, 0, -11, 1], ['Super-Pharm', 'מגבונים', 2, 24.9, 0, -4, 6],
    ['Osher Ad', 'בירה', 2, 59, 0, -9, 5], ['Osher Ad', 'גבינה צהובה', 2, 22, 0, -2, 3], ['Tiv Taam', 'נוטלה', 1, 13.9, 0, -7, 2],
  ].map(([ch, s, n, total, club, a, b]) => {
    const k = find(s);
    return { chain: CHAINS.find(c => c.name === ch).id, key: k, n, total, club: !!club, start_ts: num(day(a)) * 10000, end_ts: num(day(b)) * 10000 + 2359,
             description: `${by[k].name} ${n > 1 ? `${n} ב-${total}` : `ב-${total}`}${club ? ' לחברי מועדון' : ''}` };
  });
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const r2 = v => Math.round(v * 100) / 100;
  const pharm = { cleaning: 1, personal: 1, baby: 1 };
  function price(c, sid, key) {
    const p = by[key];
    if (!p || (c.name === 'Super-Pharm' ? !pharm[p.cat] : hash('has' + c.id + key) < 0.05)) return null;
    const v = p.base * c.f * (0.93 + 0.14 * hash(c.id + key)) * (sid === 0 ? 1.02 : sid > 1 && hash(sid + key + c.id) < 0.3 ? 1.04 : 1);
    return r2(Math.round(v * 10) / 10);
  }
  const save = (k, v) => { try { localStorage.setItem('demo-' + k, JSON.stringify(v)); } catch { /* private mode */ } };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('demo-' + k)) ?? d; } catch { return d; } };
  const HOME = { id: 'home', name: 'בית', label: 'מרכז כפר סבא', lat: 32.1773, lon: 34.9075, town: 6900, town_name: 'כפר סבא', precision: 'town' };
  const prefs = load('prefs', { mode: 'store', club: true, max_km: 5, area: 'towns', towns: [6900, 9700], travel: 'car', places: [HOME], at: 'home' });
  const it = (s, qty) => ({ key: find(s), qty, name: by[find(s)].name });
  let carts = load('carts', [
    { id: 1, name: 'קנייה שבועית', items: [it('חלב תנובה', 3), it('ביצים', 1), it("קוטג'", 2), it('לחם אחיד', 1), it('במבה', 3), it('פסטה', 3), it('קפה נמס', 1), it('שמן קנולה', 1)] },
    { id: 2, name: 'ניקיון ובית', items: [it('נייר טואלט', 1), it("ג'ל כביסה", 1), it('פיירי', 1)] }]);
  const fees = load('fees', Object.fromEntries(['7290058140886', '7290696200003', '7290055700007', '7290027600007'].map(i => [i, { delivers_here: true }])));

  const area = p => (sid, town, km) => p.area === 'towns' ? (p.towns || []).includes(town) : p.max_km == null || km <= p.max_km;
  const nearStores = (p = prefs) => CHAINS.flatMap(c => c.br.filter(b => area(p)(...b)).map(([sid, town, km]) => ({ c, sid, town, km })));
  const branchName = s => s.c.br.filter(b => b[1] === s.town).length > 1 ? `${TOWNS[s.town][0]} (${s.sid})` : TOWNS[s.town][0];
  // the best price for qty at one chain: whole bundles of its deal, the rest at the shelf price
  function line(c, sid, key, qty, club) {
    const pr = price(c, sid, key);
    if (pr == null) return { key, qty, status: 'missing' };
    const cost = (cl) => {
      let best = [pr * qty, null];
      for (const d of DEALS) if (d.chain === c.id && d.key === key && (cl || !d.club) && qty >= d.n) {
        const v = Math.floor(qty / d.n) * d.total + (qty % d.n) * pr;
        if (v < best[0] - 0.005) best = [v, d];
      }
      return [r2(best[0]), best[1]];
    };
    const [a, pa] = cost(false), [b, pb] = cost(true), promo = club ? pb : pa;
    const tag = d => d && { description: d.description, club: d.club, ends: d.end_ts };
    return { key, qty, price: pr, full: r2(pr * qty), code: key, shelf_name: null, status: 'ok', cost: club ? b : a, cost_plain: a, cost_club: b, promo: tag(promo) || null,
             club_promo: pb?.club && b < a - 0.005 ? tag(pb) : null, deals_not_counted: [],
             deals_more: DEALS.filter(d => d.chain === c.id && d.key === key && (club || !d.club) && qty < d.n && d.total < d.n * pr).map(d => ({ units: d.n, total: d.total, description: d.description })) };
  }
  function shop(c, sid, town, km, items, club) {
    const lines = items.map(i => line(c, sid, i.key, i.qty, club)), ok = lines.filter(l => l.status === 'ok'), sum = k => r2(ok.reduce((a, l) => a + l[k], 0));
    return { chain_id: c.id, chain: c.name, store_id: sid, name: sid ? branchName({ c, sid, town }) : 'אתר האינטרנט', address: '', city: sid ? TOWNS[town][0] : '', store_type: sid ? 1 : 2,
             total: sum('cost'), total_plain: sum('cost_plain'), total_club: sum('cost_club'), covered: ok.length, missing: lines.filter(l => l.status !== 'ok').map(l => l.key),
             complete: ok.length === items.length && items.length > 0, last_price_ts: now(), distance_km: sid ? km : null, lat: null, lon: null, precision: 'exact', brand: null, lines };
  }
  const order = (a, b) => (b.complete - a.complete) || (a.complete ? a.total - b.total : b.covered - a.covered) || (a.distance_km || 0) - (b.distance_km || 0);
  const rule = c => ({ fee: c.fee, reduced_fee: null, reduced_above: null, free_above: null, min_order: null, ...(c.fee == null ? { delivers: false } : {}), ...(fees[c.id] || {}) });
  function compare({ items = [], prefs: q = {} }) {
    const p = { ...prefs, ...q, places: prefs.places };
    items = items.filter(i => by[i.key]);
    const all = nearStores(p).map(s => shop(s.c, s.sid, s.town, s.km, items, p.club)).filter(e => e.covered || !items.length).sort(order);
    const deliver = p.mode === 'delivery', chains = [], no_area = [];
    for (const c of CHAINS) {
      const mine = all.filter(e => e.chain_id === c.id), ru = rule(c);
      let online = null;
      if (ru.fee != null) {
        online = shop(c, 0, 0, null, items, p.club);
        const low = ru.min_order && online.total < ru.min_order;
        const fee = ru.free_above && online.total >= ru.free_above ? 0 : ru.reduced_above && online.total >= ru.reduced_above ? ru.reduced_fee ?? ru.fee : ru.fee;
        Object.assign(online, { fee, fee_note: low ? `Below the ₪${ru.min_order} minimum order` : null, area_confirmed: !!ru.delivers_here, delivered: r2(online.total + fee), price_vs_store: null });
      }
      const s = mine[0], in_store = s ? { ...s, branches: mine, branch_count: mine.length } : null;
      if (deliver && !online) continue;
      if (deliver && !ru.delivers_here) { no_area.push({ ...online }); continue; }
      const v = deliver ? online : in_store;
      if (!v || !v.covered) continue;
      chains.push({ chain_id: c.id, name: c.name, name_he: null, score: deliver ? v.delivered : v.total, covered: v.covered, complete: v.complete, in_store, online, delivery_rule: ru });
    }
    chains.sort((a, b) => (b.complete - a.complete) || (a.complete ? a.score - b.score : b.covered - a.covered));
    return { chains, branches: all.map(e => ({ ...e, missing: e.missing.length })), stale: [], n: items.length, prefs: p, no_area, way: null, data_ts: now(), generated: Date.now() / 1000,
             items: items.map(i => { const c = cardOf(by[i.key]); return { key: i.key, qty: i.qty, name: c.name, manufacturer: c.manufacturer, is_weighted: false, scope: 'global', compared: true, min: c.min_price, max: c.max_price, stores: c.store_count, img: c.img }; }) };
  }
  const img = p => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="54" font-size="64" text-anchor="middle" dominant-baseline="middle">${p.pic}</text></svg>`);
  function per(v, size) {
    const m = /^([\d.]+) (g|kg|ml|L)$/.exec(size || ''); if (!m || v == null) return null;
    const k = +m[1] * (m[2] === 'kg' || m[2] === 'L' ? 1000 : 1);
    return m[2] === 'g' || m[2] === 'kg' ? { v: r2(v / k * 100), per: '100 g' } : { v: r2(v / k * 1000), per: 'L' };
  }
  function cardOf(p, deal) {
    const all = CHAINS.flatMap(c => c.br.map(b => price(c, b[0], p.key))).filter(v => v != null);
    const near = nearStores().map(s => ({ price: price(s.c, s.sid, p.key), chain: s.c.name, km: s.km })).filter(x => x.price != null).sort((a, b) => a.price - b.price || a.km - b.km)[0] || null;
    return { key: p.key, code: p.key, name: p.name, manufacturer: p.manufacturer, quantity: '', unit: '', is_weighted: false, scope: 'global', size: p.size, pack: p.size, img: img(p), near,
             min_price: Math.min(...all), max_price: Math.max(...all), store_count: all.length, chain_count: CHAINS.filter(c => price(c, 1, p.key) != null).length,
             per: per(deal ? deal.unit_price : near?.price ?? Math.min(...all), p.size), ...(deal ? { deal } : {}) };
  }
  function dealOf(key) {  // the best deal on a product at a branch in your area
    let best = null;
    for (const d of DEALS) {
      if (d.key !== key || (d.club && !prefs.club)) continue;
      const s = nearStores().filter(x => x.c.id === d.chain).sort((a, b) => a.km - b.km)[0], pr = s && price(s.c, s.sid, key);
      if (pr == null) continue;
      const u = r2(d.total / d.n), save_pct = 1 - u / pr;
      if (save_pct > 0.03 && (!best || u < best.unit_price)) best = { chain: s.c.name, chain_id: d.chain, store_id: s.sid, store: branchName(s), city: TOWNS[s.town][0], distance_km: s.km, price: pr, unit_price: u, typical: pr, save_pct,
        min_qty: d.n, description: d.description, start_ts: d.start_ts, end_ts: d.end_ts };
    }
    return best;
  }
  function deals(q) {
    const kind = q.get('kind'), keys = (q.get('keys') || '').split(',').filter(Boolean), mine = new Set(carts.flatMap(c => c.items.map(i => i.key)));
    return P.filter(p => kind === 'mine' ? keys.includes(p.key) : !mine.has(p.key)).map(p => [p, dealOf(p.key)]).filter(([, d]) => d
      && (kind !== 'new' || d.start_ts >= num(day(-7)) * 10000) && (kind !== 'ending' || d.end_ts <= num(day(2)) * 10000 + 2359))
      .sort((a, b) => kind === 'ending' ? a[1].end_ts - b[1].end_ts : b[1].save_pct - a[1].save_pct).map(([p, d]) => cardOf(p, d)).slice(0, +q.get('limit') || 12);
  }
  const fold = s => String(s).toLowerCase().replace(/["'׳״`]/g, '').replace(/[ךםןףץ]/g, c => ({ ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' })[c]);
  function browse(q) {
    const words = fold(q.get('terms') || '').split(/[|\s]+/).filter(Boolean), cat = q.get('cat'), sizes = (q.get('size') || '').split('|').filter(Boolean);
    const text = p => fold(`${p.name} ${p.manufacturer} ${p.key}`);
    let hit = P.filter(p => (!cat || p.cat === cat) && words.every(w => text(p).includes(w)));
    if (!hit.length && words.length > 1) hit = P.filter(p => (!cat || p.cat === cat) && text(p).includes(words[0]));  // best partial match, as the app does
    const list = hit.map(p => [p, dealOf(p.key)]), deal_n = list.filter(x => x[1]).length, count = {};
    hit.forEach(p => { if (p.size) count[p.size] = (count[p.size] || 0) + 1; });
    const cards = list.filter(([p, d]) => (!sizes.length || sizes.includes(p.size)) && (q.get('deal') !== '1' || d)).map(([p, d]) => cardOf(p, d));
    const v = c => c.deal ? c.deal.unit_price : c.near?.price ?? c.min_price, s = q.get('sort');
    if (s === 'price') cards.sort((a, b) => v(a) - v(b));
    if (s === 'saving') cards.sort((a, b) => (b.deal?.save_pct || 0) - (a.deal?.save_pct || 0));
    if (s === 'stores') cards.sort((a, b) => b.store_count - a.store_count);
    return { total: cards.length, more: false, products: cards, refine: [], deal_n, sizes: Object.entries(count).filter(x => x[1] > 1).map(([size, n]) => ({ size, n })) };
  }
  // made-up price history: up to two past changes per product and chain in the last three months
  function past(c, key) {
    const pr = price(c, 1, key); if (pr == null) return null;
    const h = hash('h' + c.id + key), g = hash('g' + c.id + key), out = [[num(day(-90)), r2(Math.round(pr * (0.92 + 0.12 * h) * 10) / 10)]];
    if (g > 0.4) out.push([num(day(-65 + Math.round(20 * h))), r2(Math.round(pr * (0.95 + 0.1 * g) * 10) / 10)]);
    out.push([num(day(-28 + Math.round(24 * g))), pr]);
    return out;
  }
  const at = (pts, d) => pts.reduce((v, [x, p]) => x <= d ? p : v, pts[0][1]);
  const history = key => ({ since: num(day(-90)), today: num(day(0)), source: null, chains: CHAINS.map(c => ({ c, pts: past(c, key) })).filter(x => x.pts)
    .map(({ c, pts }) => ({ chain_id: c.id, chain: c.name, points: pts.map(([d, v]) => [d, v, v]), ends: [], ended: false })) });
  function cartHistory({ items, chains }) {
    const series = {}, changes = {}, month = num(day(-30));
    for (const id of chains) {
      const c = CHAINS.find(x => x.id === id), ps = items.map(i => [i, past(c, i.key)]), mv = {};
      ps.forEach(([i, p]) => { if (p) { const a = at(p, month), b = p.at(-1)[1]; if (Math.abs(a - b) > 0.005) mv[i.key] = [a, b]; } });
      changes[id] = mv;
      if (ps.some(x => !x[1])) continue;
      const days = [...new Set(ps.flatMap(x => x[1].map(y => y[0])))].sort();
      series[id] = days.map(d => [d, r2(ps.reduce((s, [i, p]) => s + i.qty * at(p, d), 0))]);
    }
    return { since: num(day(-90)), series, ends: {}, changes, source: null };
  }

  // ---------------------------------------------------------------- check at the till
  const sign = (a, b, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><rect width="200" height="240" fill="#6B7470"/><rect x="14" y="40" width="172" height="150" rx="6" fill="#FFD23F"/><g direction="rtl" text-anchor="middle" fill="#1C2321" font-family="sans-serif" font-weight="700"><text x="100" y="72" font-size="20">${a}</text><text x="100" y="134" font-size="50">${b}</text><text x="100" y="172" font-size="17">${c}</text></g></svg>`);
  const photos = { 'demo-1': sign('במבה 80 גרם', '3 ב-12', 'מבצע השבוע'), 'demo-2': sign('פסטה 500 גרם', '3 ב-12', 'שלט לדוגמה') };
  const ch = n => CHAINS.find(c => c.name === n).id;
  let checks = load('checks', null) || [
    { id: 1, chain_id: ch('Shufersal'), chain_label: 'שופרסל', key: find('במבה'), name: 'במבה אסם 80 גרם', regular: 5.9, units: 3, total: 12, promo_text: '3 ב-12 ₪', valid_to: iso(day(9)), club: 0, photo: 'demo-1', status: 'open', result: null },
    { id: 2, chain_id: ch('Victory'), chain_label: 'ויקטורי', key: find('פסטה'), name: 'פסטה ספגטי אסם 500 גרם', regular: 6.5, units: 3, total: 12, promo_text: '3 ב-12 ₪', valid_to: iso(day(14)), club: 0, photo: 'demo-2', status: 'overcharged', result: { state: 'overcharged', qty: 3, paid: 19.5, expected: 12, diff: 7.5 } }];
  const areaChains = () => { const n = {}; nearStores().forEach(s => { n[s.c.id] = (n[s.c.id] || 0) + 1; }); return CHAINS.filter(c => n[c.id]).map(c => ({ id: c.id, name: c.name, name_he: c.name, branches: n[c.id] })); };
  function published(k) {
    const c = CHAINS.find(x => x.id === k.chain_id);
    if (!c || !by[k.key]) return { state: 'unknown' };
    const ps = nearStores().filter(s => s.c === c).map(s => price(c, s.sid, k.key)).filter(v => v != null);
    if (!ps.length) return { state: 'not_listed' };
    const ds = DEALS.filter(d => d.chain === c.id && d.key === k.key), same = (a, b) => Math.abs(a - b) < 0.02;
    const hit = ds.some(d => d.n === k.units && same(d.total, k.total)) || (k.units === 1 && ps.some(p => same(p, k.total)));
    return { state: hit ? 'match' : ds.length || k.units === 1 ? 'different' : 'missing', shelf_min: Math.min(...ps), shelf_max: Math.max(...ps),
             deals: ds.map(d => ({ description: d.description, until: String(d.end_ts).replace(/^(....)(..)(..).*/, '$1-$2-$3') })) };
  }
  const shelfOut = c => ({ ...c, published: c.status === 'open' ? published(c) : null });

  // photos and free words are read by the viewer's own Claude (the page's `sample` permission, asked on first use)
  const toBlob = async url => { const [h, b] = url.split(','), s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: h.slice(5).split(';')[0] }); };
  async function ask(prompt, images = []) {
    const wait = new Promise((ok, no) => setTimeout(() => no(new Error('no answer')), 90e3));
    const run = (async () => {
      const sample = await window.claude?.use?.('sample');
      if (!sample) throw new Error('unavailable');
      return sample.json(prompt + '\nAnswer with the JSON object only.', images.length ? { images: await Promise.all(images.map(toBlob)) } : {});
    })();
    return Promise.race([run, wait]);
  }
  const catalog = () => P.map(p => `${p.key} ${p.name}`).join('\n');
  const n2 = v => Number.isFinite(+v) && +v > 0 ? r2(+v) : 0, s2 = (v, n = 120) => String(v ?? '').slice(0, n);
  async function readSign(image) {
    const r = await ask(`Read this photo of a price sign on a supermarket shelf in Israel. Read only what it shows, never guess a number.
JSON: {"chain": chain name in Hebrew or "", "name": product in Hebrew, "regular_price": one unit's regular price or 0, "units": units in the deal ("3 ב-20" is 3, "1+1" is 2, plain price 1), "total": price of those units together or 0, "promo_text": the deal's wording in Hebrew or "", "valid_to": "YYYY-MM-DD" or "", "club_only": boolean, "key": the number of the same product in the list below, or ""}
Products:\n${catalog()}`, [image]);
    return { chain: s2(r.chain, 40), name: s2(r.name), regular_price: n2(r.regular_price), units: Math.max(1, Math.min(99, Math.round(+r.units) || 1)), total: n2(r.total), promo_text: s2(r.promo_text, 160),
             valid_to: /^\d{4}-\d\d-\d\d$/.test(r.valid_to) ? r.valid_to : '', club_only: r.club_only === true, key: by[r.key] ? String(r.key) : '' };
  }
  async function readReceipt(images) {
    const open = checks.filter(c => c.status === 'open');
    const r = await ask(`These photos are one Israeli supermarket receipt. For each saved sign below that you are sure is on the receipt, give the units bought and what was finally paid for them together, after the discount lines under them. Never guess a number.
JSON: {"matches": [{"id": number, "qty": number, "paid": number}]}
Signs:\n${open.map(c => `${c.id}: ${c.name} ${c.promo_text}`).join('\n')}`, images);
    const results = [];
    for (const m of Array.isArray(r.matches) ? r.matches : []) {
      const c = open.find(x => x.id === +m.id), qty = +m.qty, paid = r2(+m.paid);
      if (!c || !(qty > 0) || !(paid >= 0)) continue;
      const left = c.units > 1 ? qty % c.units : 0;
      if (left && !c.regular) continue;  // the leftover units' price isn't known
      const expected = r2(c.units > 1 ? Math.floor(qty / c.units) * c.total + left * c.regular : qty * c.total);
      const diff = r2(paid - expected), state = diff > 0.05 ? 'overcharged' : qty < c.units ? 'short' : 'ok';
      c.status = state; c.result = { state, qty, paid, expected, diff };
      results.push({ id: c.id, name: c.name, ...c.result });
    }
    save('checks', checks);
    return { results, not_found: open.filter(c => c.status === 'open').map(c => ({ id: c.id, name: c.name })) };
  }
  async function identify({ text, image }) {
    const r = await ask(`${image ? 'What grocery product is in this photo?' : `A shopper is looking for: ${JSON.stringify(s2(text, 300))}`}
Pick up to three products of the same kind from this list, best first; none if nothing fits.
JSON: {"keys": [product numbers], "label": short Hebrew name of what you understood}
Products:\n${catalog()}`, image ? [image] : []);
    const ps = (Array.isArray(r.keys) ? r.keys : []).map(k => by[k]).filter(Boolean);
    return { queries: ps.map(p => p.name).slice(0, 3), barcode: '', label: s2(r.label, 80) };
  }

  const bad = s => { const e = new Error(String(s)); e.status = s; throw e; };
  async function handle(method, url, body) {
    const u = new URL(url, 'http://x'), q = u.searchParams, path = u.pathname, m = path.match(/^\/api\/carts\/(\d+)(\/duplicate)?$/), s = path.match(/^\/api\/shelf\/(\d+)$/);
    const clean = items => (items || []).filter(i => by[i.key]).map(i => ({ key: i.key, qty: +i.qty || 1, name: by[i.key].name }));
    const keep = () => { save('carts', carts); };
    const make = (name, items) => { const c = { id: Math.max(0, ...carts.map(x => x.id)) + 1, name: name || 'עגלה', items: clean(items) }; carts.unshift(c); keep(); return c; };
    if (m) {
      const c = carts.find(x => x.id === +m[1]) || bad(404);
      if (m[2]) return make(c.name + ' (עותק)', c.items);
      if (method === 'DELETE') { carts = carts.filter(x => x !== c); keep(); return { ok: true }; }
      if (method === 'PUT') { if (body.name) c.name = body.name; if (body.items) c.items = clean(body.items); keep(); }
      return structuredClone(c);
    }
    if (s) {
      const c = checks.find(x => x.id === +s[1]) || bad(404);
      if (method === 'DELETE') checks = checks.filter(x => x !== c); else { c.status = body.status; if (c.status === 'open') c.result = null; }
      save('checks', checks);
      return { ok: true };
    }
    switch (path) {
      case '/api/me': return { mode: 'local', providers: [], user: { id: 1, name: '', onboarded: true, admin: false } };
      case '/api/status': return { index: { running: false }, products: P.length, data_ts: now(), stores: CHAINS.reduce((a, c) => a + c.br.length, 0), chains: CHAINS.length, located: 1 };
      case '/api/settings':
        if (method === 'PUT') {
          if (body.prefs) { const { home, work, ...rest } = body.prefs; Object.assign(prefs, rest); if (!prefs.places?.length) prefs.places = [HOME]; save('prefs', prefs); }
          for (const [id, r] of Object.entries(body.delivery || {})) { if (r.reset) delete fees[id]; else fees[id] = r; save('fees', fees); }
        }
        return { prefs: structuredClone(prefs), traffic: false, delivery: CHAINS.map(c => ({ chain_id: c.id, name: c.name, ...rule(c) })).sort((a, b) => (a.fee == null) - (b.fee == null)) };
      case '/api/carts': return method === 'POST' ? structuredClone(make(body.name, body.items)) : carts.map(c => ({ id: c.id, name: c.name, n: c.items.length }));
      case '/api/categories': return CATS.map(([slug, name, he, tint]) => ({ slug, name, he, tint, icon: '', line: asset(`static/cat/${slug}-line.png`), accent: asset(`static/cat/${slug}-accent.png`) }));
      case '/api/deals': return deals(q);
      case '/api/cards': return q.get('keys').split(',').map(k => by[k]).filter(Boolean).map(p => cardOf(p));
      case '/api/browse': return browse(q);
      case '/api/product': return cardOf(by[q.get('key')] || bad(404));
      case '/api/compare': return compare(body);
      case '/api/history': return history(q.get('key'));
      case '/api/history/cart': return cartHistory(body);
      case '/api/stores/near': return { home: prefs.places[0], max_km: prefs.max_km, total: nearStores().length, stores: [] };
      case '/api/drive': return { times: {}, live: false };
      case '/api/places/town-names': return Object.fromEntries(q.get('codes').split(',').map(c => [c, TOWNS[c]?.[0] || c]));
      case '/api/places/towns': return Object.entries(TOWNS).filter(([, t]) => t[0].includes(q.get('q').trim())).map(([code, t]) => ({ code: +code, name: t[0], en: '' }));
      case '/api/places/streets': return { streets: [], total: 0, no_streets: true };
      case '/api/places/locate': { const t = TOWNS[q.get('town')] || bad(404); return { label: t[0], lat: t[1], lon: t[2], town: +q.get('town'), precision: 'town' }; }
      case '/api/ai': return { on: true };
      case '/api/identify': return identify(body);
      case '/api/shelf':
        if (method === 'POST') { const c = { ...body, id: Math.max(0, ...checks.map(x => x.id)) + 1, units: body.units || 1, status: 'open', result: null }; checks.unshift(c); save('checks', checks); return shelfOut(c); }
        return { checks: checks.map(shelfOut), receipts: [], chains: areaChains(), ai: true };
      case '/api/shelf/read': {
        const photo = 'p' + Date.now(); photos[photo] = body.image;
        const chains = areaChains(), sg = await readSign(body.image).catch(() => null), f = v => fold(v).replace(/[\s-]/g, '');
        const guess = sg?.chain && chains.find(c => { const a = f(cn(c.name)), b = f(sg.chain); return b && (a.includes(b) || b.includes(a)); });
        return { sign: sg, photo, chains, chain_id: guess?.id || null, products: sg?.key ? [{ key: sg.key, name: by[sg.key].name }] : [] };
      }
      case '/api/shelf/receipt': return readReceipt(body.images);
    }
    return bad(404);
  }
  const asset = p => new URL(p, document.baseURI).href;
  const real = window.fetch.bind(window);
  window.fetch = async (url, opts = {}) => {
    if (typeof url !== 'string' || !url.startsWith('/api/')) return real(url, opts);
    try { return new Response(JSON.stringify(await handle(opts.method || 'GET', url, opts.body ? JSON.parse(opts.body) : {})), { status: 200 }); }
    catch (e) { return new Response('{}', { status: e.status || 500 }); }
  };
  return { photo: n => photos[n] || sign('הצילום לא נשמר', '?', 'בהדגמה'), sample: () => P[Math.floor(Math.random() * P.length)], byKey: by };
})();
