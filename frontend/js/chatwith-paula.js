/* Hablaris · Paula: ayuda para configurar el asistente, en un chat desplegable.
   Aparece después de pagar (myia-payment-success) y desde ahí en las pantallas de la cuenta.
   En la página de pago aprobado se abre sola con un saludo (data-paula="welcome" en el <script>). */
(function () {
  'use strict';
  if (window.__cwPaula) return;
  window.__cwPaula = true;

  var me = document.currentScript;
  var welcomeMode = me && me.getAttribute('data-paula') === 'welcome';
  var KEY_UNLOCK = 'cw_paula_unlocked';
  var KEY_SESSION = 'cw_paula_session';
  var KEY_HISTORY = 'cw_paula_history';
  var KEY_OPEN = 'cw_paula_open';

  function get(store, k) { try { return window[store].getItem(k); } catch (e) { return null; } }
  function set(store, k, v) { try { window[store].setItem(k, v); } catch (e) { /* sin storage: funciona igual */ } }
  function api() {
    return (window.ChatWithAuth && window.ChatWithAuth.api && window.ChatWithAuth.api()) ||
      (window.API_BASE_URL || 'https://chatwith-api-vxfu.onrender.com');
  }

  var SUGGESTIONS = [
    '¿Cómo comparto mi asistente con mis clientes?',
    'Ayudame a mejorar las instrucciones',
    '¿Cómo conecto Google Sheets?',
    '¿Qué hago si se queda sin mensajes?',
  ];
  var GREETING = welcomeMode
    ? '¡Listo, tu asistente ya está activo! 🎉 Soy Paula. ¿Te ayudo a dejarlo perfecto? Puedo guiarte para compartirlo, mejorar lo que responde o conectar Google.'
    : 'Hola, soy Paula 👋 ¿En qué te ayudo con tu asistente?';

  // Solo para quien ya activó un asistente: al pagar se habilita; si no, se consulta una vez.
  function unlocked() {
    if (welcomeMode) { set('localStorage', KEY_UNLOCK, '1'); return Promise.resolve(true); }
    if (get('localStorage', KEY_UNLOCK) === '1') return Promise.resolve(true);
    if (!window.ChatWithAuth || !window.ChatWithAuth.isLoggedIn || !window.ChatWithAuth.isLoggedIn()) return Promise.resolve(false);
    return window.ChatWithAuth.request('/api/myia/user-apps/me').then(function (b) {
      var ok = (b.data || []).some(function (a) { return a.is_active && a.payment_status === 'paid'; });
      if (ok) set('localStorage', KEY_UNLOCK, '1');
      return ok;
    }).catch(function () { return false; });
  }

  function sessionId() {
    var s = get('localStorage', KEY_SESSION);
    if (!s) { s = 'paula_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); set('localStorage', KEY_SESSION, s); }
    return s;
  }

  // Paula manda globos con String('texto'); si no, el texto tal cual.
  function splitBubbles(text) {
    var parts = [];
    var re = /String\(\s*(['"])([\s\S]*?)\1\s*\)/g, m;
    while ((m = re.exec(text))) parts.push(m[2].replace(/\\n/g, '\n').replace(/\\'/g, "'"));
    return parts.length ? parts : [String(text || '').trim()];
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  // Formato mínimo y seguro: negrita, links http(s) y saltos de línea.
  function format(text) {
    return esc(text)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>')
      .replace(/\n/g, '<br>');
  }

  function build() {
    var root = document.createElement('div');
    root.className = 'cw-paula';
    root.innerHTML =
      '<section class="cw-paula__panel" role="dialog" aria-label="Paula, ayuda de Hablaris" hidden>' +
      '  <header class="cw-paula__head">' +
      '    <span class="cw-paula__avatar" aria-hidden="true">P</span>' +
      '    <div><b>Paula</b><small>Te ayuda a configurar tu asistente</small></div>' +
      '    <button type="button" class="cw-paula__close" aria-label="Cerrar">×</button>' +
      '  </header>' +
      '  <div class="cw-paula__msgs" aria-live="polite"></div>' +
      '  <div class="cw-paula__chips"></div>' +
      '  <form class="cw-paula__form">' +
      '    <input type="text" maxlength="600" placeholder="Escribile a Paula…" aria-label="Mensaje para Paula" autocomplete="off">' +
      '    <button type="submit" aria-label="Enviar">➤</button>' +
      '  </form>' +
      '</section>' +
      '<button type="button" class="cw-paula__fab" aria-expanded="false">' +
      '  <span class="cw-paula__avatar" aria-hidden="true">P</span><span class="cw-paula__label">¿Te ayudo a configurarlo?</span>' +
      '</button>';
    document.body.appendChild(root);

    var panel = root.querySelector('.cw-paula__panel');
    var fab = root.querySelector('.cw-paula__fab');
    var msgs = root.querySelector('.cw-paula__msgs');
    var chips = root.querySelector('.cw-paula__chips');
    var form = root.querySelector('.cw-paula__form');
    var input = form.querySelector('input');
    var sendBtn = form.querySelector('button');
    var history = [];
    try { history = JSON.parse(get('sessionStorage', KEY_HISTORY) || '[]'); } catch (e) { history = []; }

    function save() { set('sessionStorage', KEY_HISTORY, JSON.stringify(history.slice(-40))); }
    function bubble(who, text, store) {
      var b = document.createElement('div');
      b.className = 'cw-paula__msg cw-paula__msg--' + who;
      b.innerHTML = format(text);
      msgs.appendChild(b);
      msgs.scrollTop = msgs.scrollHeight;
      if (store) { history.push({ who: who, text: text }); save(); }
      return b;
    }
    function renderChips() {
      chips.innerHTML = '';
      if (history.some(function (h) { return h.who === 'me'; })) return;
      SUGGESTIONS.forEach(function (s) {
        var c = document.createElement('button');
        c.type = 'button'; c.className = 'cw-paula__chip'; c.textContent = s;
        c.addEventListener('click', function () { send(s); });
        chips.appendChild(c);
      });
    }

    if (history.length) history.forEach(function (h) { bubble(h.who, h.text, false); });
    else bubble('paula', GREETING, true);
    renderChips();

    function setOpen(open) {
      panel.hidden = !open;
      root.classList.toggle('is-open', open);
      fab.setAttribute('aria-expanded', String(open));
      set('sessionStorage', KEY_OPEN, open ? '1' : '0');
      if (open) { msgs.scrollTop = msgs.scrollHeight; setTimeout(function () { input.focus(); }, 50); }
    }
    fab.addEventListener('click', function () { setOpen(panel.hidden); });
    root.querySelector('.cw-paula__close').addEventListener('click', function () { setOpen(false); fab.focus(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) setOpen(false); });

    var busy = false;
    function send(text) {
      text = String(text || '').trim();
      if (!text || busy) return;
      busy = true; sendBtn.disabled = true;
      bubble('me', text, true);
      chips.innerHTML = '';
      input.value = '';
      var typing = document.createElement('div');
      typing.className = 'cw-paula__msg cw-paula__msg--paula cw-paula__typing';
      typing.innerHTML = '<i></i><i></i><i></i>';
      msgs.appendChild(typing); msgs.scrollTop = msgs.scrollHeight;

      fetch(api() + '/api/myia/paula-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, sessionId: sessionId() }),
      }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (b) {
        typing.remove();
        if (!b.success || !b.response) throw new Error(b.error || 'sin respuesta');
        var parts = splitBubbles(b.response);
        parts.forEach(function (p, i) { setTimeout(function () { bubble('paula', p, true); }, i * 600); });
      }).catch(function () {
        typing.remove();
        bubble('paula', 'Uy, no pude responderte ahora. Probá de nuevo en un ratito o escribinos por WhatsApp: https://wa.me/13237093568', false);
      }).then(function () { busy = false; sendBtn.disabled = false; });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });

    if (welcomeMode) setTimeout(function () { setOpen(true); }, 900);
    else if (get('sessionStorage', KEY_OPEN) === '1') setOpen(true);
  }

  function start() { unlocked().then(function (ok) { if (ok) build(); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
