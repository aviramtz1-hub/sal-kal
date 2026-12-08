// Find a product from a photo or from plain words (this fork). The server asks Claude for search words, and the
// app's own search shows the products. Only when the server has an API key (GET /api/ai); otherwise nothing shows.
// Runs after app.js and uses its globals: $, t, esc, api, topQ, runLive, B.
const Find = (() => {
  let on = false, alts = [], altsFor = '';
  const ready = api('/api/ai', { quiet: true }).then(r => { on = !!r?.on; return on; }).catch(() => false);

  async function ask(body) {
    try { return await api('/api/identify', { method: 'POST', body }); }
    catch (e) { throw new Error(/^429 /.test(e.message) ? t('Smart search is used up for today') : t('Smart search didn’t work — try again')); }
  }
  // show the answer: its first search in the box, the others as suggestions on the results page
  function show(res, fallbackText) {
    const qs = res.queries || [];
    const q = qs[0] || res.barcode || fallbackText || '';
    if (!q) return false;
    alts = qs.slice(1); altsFor = q;
    topQ.value = q;
    runLive();
    return true;
  }
  async function fromText(text) {
    const res = await ask({ text });
    if (!show(res, '')) throw new Error(t('Couldn’t tell what you meant'));
  }
  async function fromImage(dataUrl) {
    const res = await ask({ image: dataUrl });
    if (res.barcode) {  // the digits showed in the photo: straight to that product when it's here
      try { await api('/api/product?key=' + encodeURIComponent(res.barcode), { quiet: true }); go('#/p/' + encodeURIComponent(res.barcode)); return res; }
      catch { /* not here: search by the words */ }
    }
    if (!show(res, '')) throw new Error(t('Couldn’t recognize the product'));
    return res;
  }

  // on the results page: "Smart search" for what was typed, and other searches the last answer suggested
  function afterList(r) {
    let box = $('#ai-row');
    const terms = (B.terms || []).join(' ').trim();
    if (!on || B.cat || terms.length < 2) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('div');
      box.id = 'ai-row';
      box.className = 'ai-row';
      $('#b-title').after(box);
    }
    const more = altsFor === terms && alts.length
      ? `<span class="facet-label">${t('Also try')}</span>` + alts.map(a => `<button class="pill sug" type="button" data-ai-alt="${esc(a)}"><bdi>${esc(a)}</bdi></button>`).join('')
      : '';
    box.innerHTML = `${more}<button class="pill ai-ask" type="button" data-ai-ask>${r.total ? t('Not it? Smart search') : t('Smart search')}</button>`;
  }
  document.addEventListener('click', async e => {
    const alt = e.target.closest('[data-ai-alt]');
    if (alt) { altsFor = alt.dataset.aiAlt; alts = alts.filter(a => a !== altsFor); topQ.value = altsFor; runLive(); return; }
    const b = e.target.closest('[data-ai-ask]');
    if (!b || b.disabled) return;
    const text = topQ.value.trim() || (B.terms || []).join(' ');
    b.disabled = true; b.textContent = t('Thinking…');
    try { await fromText(text); }
    catch (err) { b.textContent = err.message; setTimeout(() => { b.disabled = false; b.textContent = t('Smart search'); }, 2500); }
  });

  ready.then(o => { if (o && document.body.dataset.view === 'browse') afterList({ total: $('#b-cards .card') ? 1 : 0 }); });
  return { ready, isOn: () => on, fromImage, fromText, afterList };
})();
