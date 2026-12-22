'use strict';
// The demo's changes to the app, after app.js: no map (its tiles come from a site this page may not reach), and the
// barcode button reads a photo of the barcode, since a live camera isn't available everywhere this page opens.
initMap = async () => { $('#map-wrap').hidden = true; };
renderStoreCard = async () => { $('#store-card').hidden = true; };
(() => {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'q-scan';
  btn.title = t('Scan a barcode'); btn.setAttribute('aria-label', btn.title);
  btn.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 6.5V4.2C3 3.5 3.5 3 4.2 3h2.3M13.5 3h2.3c.7 0 1.2.5 1.2 1.2v2.3M17 13.5v2.3c0 .7-.5 1.2-1.2 1.2h-2.3M6.5 17H4.2C3.5 17 3 16.5 3 15.8v-2.3"/><path d="M6.5 7v6M9 7v6M11.5 7v6M14 7v6" stroke-width="1.4"/></g></svg>';
  $('.top-search').append(btn);
  $('.top-search').classList.add('has-scan');
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true, id: 'demo-photo' });
  document.body.append(inp);
  const dlg = document.createElement('dialog');
  dlg.className = 'sheet narrow'; dlg.id = 'demo-scan';
  dlg.innerHTML = `<div class="sheet-inner"><p class="confirm-q" id="demo-scan-msg"></p><div class="sheet-actions demo-acts">
    <button class="primary" type="button" data-demo="photo">לצלם מוצר</button><button class="ghost" type="button" data-demo="sample">סריקה לדוגמה</button><button class="ghost" type="button" data-demo="close">סגירה</button></div></div>`;
  document.body.append(dlg);
  const msg = $('#demo-scan-msg'), first = 'מצלמים את המוצר, ו-Claude מזהה אותו ומחפש מוצר דומה בהדגמה. באפליקציה המלאה מכוונים את המצלמה לברקוד והמוצר נפתח מיד.';
  btn.onclick = () => { msg.textContent = first; dlg.showModal(); };
  dlg.addEventListener('click', e => {
    const what = e.target.dataset?.demo;
    if (what === 'photo') { inp.value = ''; inp.click(); }
    if (what === 'sample') { dlg.close(); go('#/p/' + DEMO.sample().key); }
    if (what === 'close' || e.target === dlg) dlg.close();
  });
  inp.addEventListener('change', async () => {
    const f = inp.files[0]; if (!f) return;
    msg.textContent = 'מזהה את המוצר…';
    try {
      const im = await createImageBitmap(f), k = Math.min(1, 1024 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
      cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      await Find.fromImage(cv.toDataURL('image/jpeg', 0.85));
      dlg.close();
    } catch { msg.textContent = 'לא נמצא מוצר דומה בהדגמה (יש בה רק כ-50 מוצרים), או שהזיהוי לא זמין כאן. אפשר לנסות מוצר אחר, או סריקה לדוגמה.'; }
  });
})();
