/* ChatWith · Google Tag Manager con consentimiento de cookies.
   Se carga en el <head> (sin async ni defer) para que el consentimiento quede definido
   ANTES de que GTM dispare cualquier etiqueta.
   - Por defecto todo lo de medición y publicidad queda "denied" (Consent Mode v2).
   - Si la persona acepta, se habilita la medición y se recuerda la elección por 6 meses.
   - No se carga en las páginas de chat de los clientes (allí no hay medición). */
(function () {
  'use strict';
  var GTM_ID = 'GTM-M367WCR7';
  var KEY = 'cw_consent_v1';
  var MAX_AGE_MS = 182 * 864e5;

  function readChoice() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && c.at && Date.now() - c.at < MAX_AGE_MS && (c.v === 'granted' || c.v === 'denied')) return c.v;
    } catch (e) { /* sin storage */ }
    return null;
  }
  function saveChoice(v) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: v, at: Date.now() })); } catch (e) { /* sin storage */ }
  }

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  var choice = readChoice();
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: choice === 'granted' ? 'granted' : 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
    wait_for_update: 500,
  });
  gtag('set', 'ads_data_redaction', true);

  // Cargador oficial de Google Tag Manager.
  window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtm.js?id=' + GTM_ID;
  (document.head || document.documentElement).appendChild(s);

  // Scripts que dejan cookies de terceros (Tapfiliate) corren solo con consentimiento.
  var pending = [];
  function whenGranted(fn) {
    if (readChoice() === 'granted') { try { fn(); } catch (e) { /* noop */ } }
    else pending.push(fn);
  }
  // Afiliados (Tapfiliate): mide de qué afiliado viene una venta.
  function loadAffiliates() {
    if (window.__cwTap) return;
    window.__cwTap = true;
    (function (t, a) { t.TapfiliateObject = a; t[a] = t[a] || function () { (t[a].q = t[a].q || []).push(arguments); }; })(window, 'tap');
    var tf = document.createElement('script');
    tf.async = true;
    tf.src = 'https://script.tapfiliate.com/tapfiliate.js';
    document.head.appendChild(tf);
    window.tap('create', '65980-934550', { integration: 'crysantem' });
    window.tap('detect');
  }

  function apply(v) {
    saveChoice(v);
    gtag('consent', 'update', { analytics_storage: v });
    window.dataLayer.push({ event: v === 'granted' ? 'cw_consent_granted' : 'cw_consent_denied' });
    if (v === 'granted') { var list = pending; pending = []; list.forEach(function (fn) { try { fn(); } catch (e) { /* noop */ } }); }
  }

  var CSS = '' +
    '.cw-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483600;max-width:560px;margin:0 auto;padding:18px 18px 16px;border-radius:16px;' +
    'background:#0f1116;color:#e9ecf1;border:1px solid rgba(255,255,255,.12);box-shadow:0 24px 60px -20px rgba(0,0,0,.8);font:14px/1.5 Inter,system-ui,sans-serif}' +
    '.cw-consent p{margin:0 0 12px}.cw-consent a{color:#3cf29b}' +
    '.cw-consent__row{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}' +
    '.cw-consent button{cursor:pointer;border-radius:999px;padding:9px 16px;font:600 13px/1 Inter,system-ui,sans-serif;border:1px solid rgba(255,255,255,.18);background:transparent;color:#e9ecf1}' +
    '.cw-consent button.is-primary{background:#3cf29b;border-color:#3cf29b;color:#04140c}' +
    '.cw-consent button:focus-visible{outline:2px solid #3cf29b;outline-offset:2px}';

  function showBanner() {
    if (document.querySelector('.cw-consent')) return;
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    var box = document.createElement('div');
    box.className = 'cw-consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Preferencias de cookies');
    box.innerHTML = '<p>Usamos cookies propias para que el sitio funcione y, si aceptás, cookies de Google para medir visitas y mejorar ChatWith. No usamos cookies de publicidad. <a href="politica-cookies.html">Más información</a></p>' +
      '<div class="cw-consent__row"><button type="button" data-v="denied">Solo necesarias</button><button type="button" class="is-primary" data-v="granted">Aceptar</button></div>';
    box.addEventListener('click', function (e) {
      var v = e.target && e.target.getAttribute('data-v');
      if (!v) return;
      apply(v);
      box.remove();
    });
    document.body.appendChild(box);
  }

  // Para el link "Preferencias de cookies" del pie de página.
  window.ChatWithConsent = { open: showBanner, get: readChoice, whenGranted: whenGranted, loadAffiliates: function () { whenGranted(loadAffiliates); } };

  if (!choice) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showBanner);
    else showBanner();
  }
})();
