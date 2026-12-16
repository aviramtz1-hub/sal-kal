// "Check at the till" (this fork): photograph a deal's shelf sign, keep it on the household's list, and after shopping
// photograph the receipt to see whether the till charged what the sign said. Page: #/shelf.
// Photos are taken with the phone's own camera through a file input (works on http too, and on every phone).
// Runs after app.js and uses its globals: $, t, esc, api, money, toast, confirmSheet, cn.
const Shelf = (() => {
  const view = () => $('#view-shelf');
  let data = null, draft = null, receipt = [], busy = '', lastResult = null;

  // a photo from the camera, made smaller (most `side` px on its long edge) and sent as a JPEG data URL
  function shrink(file, side) {
    return new Promise((ok, fail) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        ok(cv.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(new Error(t('Couldn’t open the photo'))); };
      img.src = url;
    });
  }
  function camera(cb) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
    inp.addEventListener('change', () => { if (inp.files[0]) cb(inp.files[0]); });
    inp.click();
  }
  const err = e => /^429 /.test(e.message) ? t('Photo reading is used up for today')
    : /^413 /.test(e.message) ? t('The photo is too large') : t('Couldn’t read the photo — try again');
  const photoUrl = name => '/api/shelf/photo/' + encodeURIComponent(name);
  const chainLabel = ch => ch ? cn(ch.name) : '';

  async function load() {
    try { data = await api('/api/shelf'); }
    catch { data = data || { checks: [], receipts: [], chains: [], ai: false }; toast(t('Couldn’t load the list'), null, null, 'error'); }
    render();
  }
  function open() { render(); load(); }

  // ---------------------------------------------------------------- a sign
  async function takeSign(file) {
    busy = 'sign'; render();
    try {
      const image = await shrink(file, 1600);
      const r = await api('/api/shelf/read', { method: 'POST', body: { image } });
      const s = r.sign || {};
      draft = { photo: r.photo, products: r.products || [], chains: r.chains || data?.chains || [], read: !!r.sign,
                key: r.products?.[0]?.key || '', name: s.name || r.products?.[0]?.name || '', chain_id: r.chain_id || '',
                regular: s.regular_price || '', units: s.units || 1, total: s.total || '', promo_text: s.promo_text || '',
                valid_to: s.valid_to || '', club: !!s.club_only };
    } catch (e) { toast(err(e), null, null, 'error'); }
    busy = ''; render();
  }
  function draftForm() {
    const d = draft;
    const prods = d.products.map(p => `<label class="sh-opt"><input type="radio" name="sh-key" value="${esc(p.key)}" ${p.key === d.key ? 'checked' : ''}>
        <bdi>${esc(p.name || p.key)}</bdi></label>`).join('');
    const chains = d.chains.map(ch => `<option value="${esc(ch.id)}" ${ch.id === d.chain_id ? 'selected' : ''}>${esc(chainLabel(ch))}</option>`).join('');
    return `<section class="sh-draft">
      <img class="sh-photo" src="${photoUrl(d.photo)}" alt="">
      <div class="sh-fields">
        <p class="sh-note">${d.read ? t('Check what was read from the sign, and fix anything wrong.') : t('Type what the sign says.')}</p>
        <label>${t('Product')}<input id="sh-name" value="${esc(d.name)}" dir="auto"></label>
        ${prods ? `<fieldset class="sh-prods"><legend>${t('Which product is it?')}</legend>${prods}
          <label class="sh-opt"><input type="radio" name="sh-key" value="" ${d.key ? '' : 'checked'}>${t('None of these')}</label></fieldset>` : ''}
        <label>${t('Chain')}<select id="sh-chain"><option value="">${t('Pick the chain')}</option>${chains}</select></label>
        <div class="sh-row">
          <label>${t('Units in the deal')}<input id="sh-units" type="number" inputmode="numeric" min="1" max="99" value="${esc(d.units)}"></label>
          <label>${t('Deal price (₪)')}<input id="sh-total" type="number" inputmode="decimal" step="0.01" min="0" value="${esc(d.total)}"></label>
          <label>${t('Regular price (₪)')}<input id="sh-regular" type="number" inputmode="decimal" step="0.01" min="0" value="${esc(d.regular)}"></label>
        </div>
        <label>${t('Deal as written')}<input id="sh-text" value="${esc(d.promo_text)}" dir="auto"></label>
        <div class="sh-row">
          <label>${t('Valid until')}<input id="sh-to" type="date" value="${esc(d.valid_to)}"></label>
          <label class="sh-check"><input id="sh-club" type="checkbox" ${d.club ? 'checked' : ''}>${t('Club members only')}</label>
        </div>
        <div class="sh-btns"><button class="primary" type="button" data-sh="save">${t('Save to the list')}</button>
          <button class="pill" type="button" data-sh="cancel">${t('Cancel')}</button></div>
      </div></section>`;
  }
  async function saveDraft() {
    const v = id => $(id).value.trim();
    const ch = draft.chains.find(x => x.id === v('#sh-chain'));
    const body = { photo: draft.photo, name: v('#sh-name'), key: document.querySelector('input[name="sh-key"]:checked')?.value || '',
                   chain_id: ch?.id || '', chain_label: chainLabel(ch), units: Number(v('#sh-units')) || 1,
                   total: Number(v('#sh-total')) || null, regular: Number(v('#sh-regular')) || null,
                   promo_text: v('#sh-text'), valid_to: v('#sh-to'), club: $('#sh-club').checked };
    if (!body.name && !body.key) return toast(t('Name the product'), null, null, 'error');
    if (!body.total) return toast(t('Type the deal price'), null, null, 'error');
    try {
      await api('/api/shelf', { method: 'POST', body });
      draft = null; toast(t('Saved — check it at the till'));
      load();
    } catch { toast(t('Couldn’t save — try again'), null, null, 'error'); }
  }

  // ---------------------------------------------------------------- the receipt
  async function addReceiptPart(file) {
    try { receipt.push(await shrink(file, 2000)); } catch (e) { toast(e.message, null, null, 'error'); }
    render();
  }
  async function checkReceipt() {
    busy = 'receipt'; render();
    try {
      lastResult = await api('/api/shelf/receipt', { method: 'POST', body: { images: receipt } });
      receipt = [];
      await load();
    } catch (e) { toast(err(e), null, null, 'error'); }
    busy = ''; render();
  }
  function receiptBox() {
    if (!receipt.length) return '';
    return `<section class="sh-receipt">
      <div class="sh-thumbs">${receipt.map(src => `<img src="${src}" alt="">`).join('')}</div>
      <p class="sh-note">${t('A long receipt? Add the next part, top to bottom (up to 3).')}</p>
      <div class="sh-btns"><button class="primary" type="button" data-sh="check" ${busy ? 'disabled' : ''}>${busy === 'receipt' ? t('Reading the receipt…') : t('Check the receipt')}</button>
        ${receipt.length < 3 ? `<button class="pill" type="button" data-sh="part">${t('Add a part')}</button>` : ''}
        <button class="pill" type="button" data-sh="drop">${t('Cancel')}</button></div></section>`;
  }
  function resultBox() {
    const r = lastResult;
    if (!r) return '';
    const bad = r.results.filter(x => x.state === 'overcharged');
    const sum = bad.reduce((a, x) => a + x.diff, 0);
    const head = bad.length ? t('Overcharged on {n} — {sum} more than the signs', { n: bad.length, sum: money(sum) })
      : r.results.length ? t('Everything found on the receipt was charged as the sign said') : t('None of the saved signs was found on this receipt');
    return `<section class="sh-summary ${bad.length ? 'bad' : 'good'}"><strong>${head}</strong>
      ${r.not_found?.length && r.results.length ? `<p>${t('Not on this receipt: {names}', { names: r.not_found.map(x => esc(x.name)).join(', ') })}</p>` : ''}
      <button class="pill" type="button" data-sh="dismiss-result">${t('OK')}</button></section>`;
  }

  // ---------------------------------------------------------------- the list
  function published(p) {
    if (!p) return '';
    const deals = (p.deals || []).map(d => `<li><bdi>${esc(d.description)}</bdi>${d.until ? ` · ${t('until {d}', { d: esc(d.until) })}` : ''}</li>`).join('');
    const shelf = p.shelf_min != null ? (p.shelf_min === p.shelf_max ? money(p.shelf_min) : `${money(p.shelf_min)}–${money(p.shelf_max)}`) : '';
    const say = {
      match: [t('The chain publishes this deal at your branches'), 'good'],
      different: [t('The chain’s files show other terms at your branches'), 'warn'],
      missing: [t('The chain’s files don’t show this deal at your branches — keep the photo for the till'), 'warn'],
      not_listed: [t('The chain doesn’t list this product at your branches'), 'muted'],
    }[p.state];
    if (!say) return '';
    return `<div class="sh-pub ${say[1]}">${say[0]}${p.state === 'different' || p.state === 'missing'
      ? `${shelf ? `<p>${t('Shelf price in the files: {p}', { p: shelf })}</p>` : ''}${deals ? `<ul>${deals}</ul>` : ''}` : ''}</div>`;
  }
  function verdict(c) {
    const r = c.result;
    if (!r) return '';
    if (c.status === 'overcharged') return `<div class="sh-res bad"><strong>${t('Charged {d} too much', { d: money(r.diff) })}</strong>
      <p>${t('Paid {paid} for {q}; the sign says {exp}. Show the sign’s photo at the till or customer service: by law you pay the lower price.', { paid: money(r.paid), q: r.qty, exp: money(r.expected) })}</p></div>`;
    if (c.status === 'short') return `<div class="sh-res warn">${t('Bought {q}; the deal needs {n}', { q: r.qty, n: c.units })}</div>`;
    if (c.status === 'ok') return `<div class="sh-res good">${t('Charged as the sign said')}</div>`;
    return '';
  }
  function terms(c) {
    const deal = c.units > 1 ? t('{n} for {p}', { n: c.units, p: money(c.total) }) : money(c.total);
    return [deal, c.regular ? t('instead of {p} each', { p: money(c.regular) }) : '', c.club ? t('club') : '',
            c.valid_to ? t('until {d}', { d: esc(c.valid_to) }) : ''].filter(Boolean).join(' · ');
  }
  function card(c) {
    return `<li class="sh-card s-${c.status}" data-id="${c.id}">
      ${c.photo ? `<a href="${photoUrl(c.photo)}" target="_blank" rel="noopener"><img class="sh-thumb" src="${photoUrl(c.photo)}" alt="${esc(t('Sign photo'))}" loading="lazy"></a>` : '<span class="sh-thumb"></span>'}
      <div class="sh-body"><strong><bdi>${esc(c.name)}</bdi></strong>
        <p class="sh-terms">${c.chain_label ? `<bdi>${esc(c.chain_label)}</bdi> · ` : ''}${terms(c)}</p>
        ${c.promo_text ? `<p class="sh-said"><bdi>${esc(c.promo_text)}</bdi></p>` : ''}
        ${c.status === 'open' ? published(c.published) : verdict(c)}
        <div class="sh-acts">${c.status === 'open' ? `<button class="pill" type="button" data-sh="ok">${t('Charged right')}</button>`
          : `<button class="pill" type="button" data-sh="reopen">${t('Check again')}</button>`}
          <button class="pill" type="button" data-sh="del">${t('Delete')}</button></div></div></li>`;
  }

  function render() {
    const el = view();
    if (!el || document.body.dataset.view !== 'shelf') return;
    const checks = data?.checks || [];
    const open = checks.filter(c => c.status === 'open'), done = checks.filter(c => c.status !== 'open');
    el.innerHTML = `<h1>${t('Check at the till')}</h1>
      <div class="sh-top">
        <button class="primary" type="button" data-sh="sign" ${busy ? 'disabled' : ''}>${busy === 'sign' ? t('Reading the sign…') : t('Photograph a deal')}</button>
        ${data?.ai && open.length ? `<button class="pill" type="button" data-sh="receipt" ${busy ? 'disabled' : ''}>${t('Photograph the receipt')}</button>` : ''}
      </div>
      ${data && !data.ai ? `<p class="sh-note">${t('Reading photos needs a Claude key (step 5 of the install guide). Until then, signs are saved with their photo and you type the numbers.')}</p>` : ''}
      ${resultBox()}${receiptBox()}${draft ? draftForm() : ''}
      ${data ? (open.length ? `<h2>${t('To check ({n})', { n: open.length })}</h2><ul class="sh-list">${open.map(card).join('')}</ul>`
        : (!draft && !done.length ? `<p class="sh-empty">${t('Saw a deal on a shelf? Photograph its sign, and after shopping photograph the receipt: the app shows if you were charged more.')}</p>` : ''))
        : '<div class="skeleton"></div>'}
      ${done.length ? `<h2>${t('Checked')}</h2><ul class="sh-list">${done.map(card).join('')}</ul>` : ''}`;
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-sh]');
    if (!b || !view()?.contains(b)) return;
    const id = Number(b.closest('[data-id]')?.dataset.id), what = b.dataset.sh;
    if (what === 'sign') camera(takeSign);
    else if (what === 'receipt' || what === 'part') camera(addReceiptPart);
    else if (what === 'check') checkReceipt();
    else if (what === 'drop') { receipt = []; render(); }
    else if (what === 'save') saveDraft();
    else if (what === 'cancel') { draft = null; render(); }
    else if (what === 'dismiss-result') { lastResult = null; render(); }
    else if (what === 'ok' || what === 'reopen') {
      try { await api(`/api/shelf/${id}`, { method: 'PUT', body: { status: what === 'ok' ? 'ok' : 'open' } }); load(); }
      catch { toast(t('Couldn’t save — try again'), null, null, 'error'); }
    } else if (what === 'del') {
      if (!await confirmSheet(t('Delete this sign and its photo?'), t('Delete'))) return;
      try { await api(`/api/shelf/${id}`, { method: 'DELETE' }); load(); }
      catch { toast(t('Couldn’t save — try again'), null, null, 'error'); }
    }
  });
  document.addEventListener('change', e => { if (e.target.name === 'sh-key' && draft) {
    draft.key = e.target.value;
    const p = draft.products.find(x => x.key === draft.key);
    if (p && !$('#sh-name').value.trim()) $('#sh-name').value = p.name;
  } });
  return { open };
})();
