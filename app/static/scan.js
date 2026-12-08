// Scan a product's barcode with the phone camera (this fork). Uses the browser's BarcodeDetector where it exists
// (Chrome on Android); elsewhere (iPhone Safari, Firefox) it loads the bundled ZXing reader only when first needed.
// A scanned code opens that product's page; a code this server doesn't know goes into the search box instead.
// Runs after app.js and uses its globals: $, t, api, go, topQ, runLive.
(() => {
  const box = $('.top-search');
  if (!box || !navigator.mediaDevices?.getUserMedia) return;  // no camera API (or not https): no button
  const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'q-scan';
  btn.title = t('Scan a barcode'); btn.setAttribute('aria-label', btn.title);
  btn.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 6.5V4.2C3 3.5 3.5 3 4.2 3h2.3M13.5 3h2.3c.7 0 1.2.5 1.2 1.2v2.3M17 13.5v2.3c0 .7-.5 1.2-1.2 1.2h-2.3M6.5 17H4.2C3.5 17 3 16.5 3 15.8v-2.3"/><path d="M6.5 7v6M9 7v6M11.5 7v6M14 7v6" stroke-width="1.4"/></g></svg>';
  box.appendChild(btn);  // after the clear button, which CSS shows only right after the input
  box.classList.add('has-scan');

  let zxing = null;  // the fallback reader's script, loaded once
  const loadZxing = () => zxing || (zxing = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = '/static/vendor/zxing.min.js';
    s.onload = () => ok(window.ZXing);
    s.onerror = fail;
    document.head.appendChild(s);
  }));

  async function makeReader() {
    if ('BarcodeDetector' in window) {
      try {
        const have = await BarcodeDetector.getSupportedFormats();
        const want = FORMATS.filter(f => have.includes(f));
        if (want.length) {
          const d = new BarcodeDetector({ formats: want });
          return async video => (await d.detect(video))[0]?.rawValue || null;
        }
      } catch { /* fall through to ZXing */ }
    }
    const Z = await loadZxing();
    const hints = new Map([[Z.DecodeHintType.POSSIBLE_FORMATS,
      [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]],
      [Z.DecodeHintType.TRY_HARDER, true]]);
    const reader = new Z.MultiFormatReader();
    reader.setHints(hints);
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    return async video => {
      const w = video.videoWidth, h = video.videoHeight;
      if (!w || !h) return null;
      // the middle band of the picture, where the aiming frame is: smaller and faster to read
      const bw = Math.round(w * 0.9), bh = Math.round(h * 0.5), bx = (w - bw) >> 1, by = (h - bh) >> 1;
      cv.width = bw; cv.height = bh;
      cx.drawImage(video, bx, by, bw, bh, 0, 0, bw, bh);
      const px = cx.getImageData(0, 0, bw, bh).data, lum = new Uint8ClampedArray(bw * bh);
      for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
      try {
        return reader.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(lum, bw, bh)))).getText();
      } catch { return null; }  // nothing found in this frame
    };
  }

  // the same product may be listed under its EAN-13 with or without leading zeros (UPC codes especially)
  function candidates(code) {
    const bare = code.replace(/^0+/, ''), out = [code];
    if (bare !== code) out.push(bare);
    if (code.length === 12) out.push('0' + code);
    return out;
  }
  async function openCode(code) {
    for (const key of candidates(code)) {
      try { await api('/api/product?key=' + encodeURIComponent(key)); go('#/p/' + encodeURIComponent(key)); return; }
      catch { /* not this one */ }
    }
    topQ.value = code;  // unknown here: search for it, which also says so when nothing matches
    runLive();
  }

  let dlg = null;
  function close() {
    if (!dlg) return;
    dlg.stop = true;
    dlg.stream?.getTracks().forEach(tr => tr.stop());
    dlg.el.remove();
    dlg = null;
  }
  async function open() {
    close();
    const el = document.createElement('div');
    el.className = 'scan-dlg';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="scan-in">
        <video playsinline muted autoplay></video><div class="scan-aim" aria-hidden="true"></div>
        <p class="scan-msg">${t('Point the camera at the barcode')}</p>
        <div class="scan-btns">${typeof Find !== 'undefined' && Find.isOn() ? `<button type="button" class="scan-photo">${t('No barcode? Identify from the photo')}</button>` : ''}
        <button type="button" class="scan-close">${t('Close')}</button></div></div>`;
    document.body.appendChild(el);
    const me = dlg = { el, stop: false, stream: null };
    el.querySelector('.scan-close').addEventListener('click', close);
    el.addEventListener('click', e => { if (e.target === el) close(); });
    const msg = el.querySelector('.scan-msg'), video = el.querySelector('video');
    el.querySelector('.scan-photo')?.addEventListener('click', async e => {
      // a still of the camera picture, at most 1024px, sent for Claude to recognize the product
      const w = video.videoWidth, h = video.videoHeight;
      if (!w || !h) return;
      const k = Math.min(1, 1024 / Math.max(w, h)), cv = document.createElement('canvas');
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cv.getContext('2d').drawImage(video, 0, 0, cv.width, cv.height);
      const shot = cv.toDataURL('image/jpeg', 0.85);
      me.stop = true;  // no more barcode reading
      video.pause();
      e.target.disabled = true;
      msg.textContent = t('Recognizing the product…');
      try { await Find.fromImage(shot); close(); }
      catch (err) { msg.textContent = err.message; e.target.disabled = false; }
    });
    try {
      me.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch {
      msg.textContent = t('No camera access. Allow the camera for this site, or type the barcode in the search box.');
      return;
    }
    if (me.stop) { me.stream.getTracks().forEach(tr => tr.stop()); return; }
    video.srcObject = me.stream;
    await video.play().catch(() => {});
    let read;
    try { read = await makeReader(); }
    catch { msg.textContent = t('This browser can’t read barcodes. Type the barcode in the search box.'); return; }
    let last = '', same = 0;
    while (!me.stop) {
      const code = await read(video).catch(() => null);
      if (code && /^\d{8,14}$/.test(code)) {
        same = code === last ? same + 1 : 1; last = code;
        if (same >= 2 || 'BarcodeDetector' in window) {  // ZXing: the same code twice, so a misread doesn't win
          navigator.vibrate?.(60);
          close();
          openCode(code);
          return;
        }
      }
      await new Promise(r => setTimeout(r, 120));
    }
  }
  btn.addEventListener('click', open);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
})();
