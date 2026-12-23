/* Hablaris · Contador de visitas propio: página, sitio de origen y tipo de pantalla.
   Sin cookies, sin identificadores y sin la parte "?..." de la dirección. */
(function () {
  'use strict';
  try {
    if (navigator.doNotTrack === '1' || typeof fetch !== 'function') return;
    var local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    var api = window.BACKEND_API_URL || (local ? location.origin : 'https://crysantem-backend.onrender.com');
    var first = !sessionStorage.getItem('cwVisit');
    sessionStorage.setItem('cwVisit', '1');
    var source = '';
    if (first && document.referrer) {
      var host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host !== location.hostname.replace(/^www\./, '')) source = host;
    }
    var page = location.pathname.split('/').pop();
    fetch(api + '/api/track', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: !page || page === 'index.html' ? '/' : '/' + page, source: source, first: first, device: window.innerWidth < 768 ? 'celular' : 'computadora' })
    }).catch(function () { /* contar visitas nunca molesta a quien navega */ });
  } catch (e) { /* sin almacenamiento: no se cuenta */ }
})();
