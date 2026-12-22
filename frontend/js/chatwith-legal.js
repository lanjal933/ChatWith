/* Hablaris · Centro legal: índice activo, preferencias de cookies y botón de arrepentimiento. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var y = $('lgYear'); if (y) y.textContent = new Date().getFullYear();

  // "Preferencias de cookies" vuelve a abrir el aviso.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-cookie-prefs]');
    if (!a) return;
    e.preventDefault();
    if (window.ChatWithConsent) window.ChatWithConsent.open();
  });

  // Índice: marca la sección visible.
  var links = Array.prototype.slice.call(document.querySelectorAll('.lg-toc a'));
  var byId = {};
  links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('is-active'); });
        var a = byId[en.target.id];
        if (a) a.classList.add('is-active');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    document.querySelectorAll('.lg-sec').forEach(function (s) { io.observe(s); });
  }

  // Botón de arrepentimiento
  var form = $('withdrawForm');
  if (!form) return;
  var msg = $('wMsg');
  var api = (window.API_CONFIG && window.API_CONFIG.backendUrl) || window.BACKEND_API_URL || 'https://chatwith-api-vxfu.onrender.com';
  function say(text, kind) { msg.textContent = text; msg.className = 'lg-form__msg' + (kind ? ' is-' + kind : ''); }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('wName'), email = $('wEmail');
    [name, email].forEach(function (i) { i.removeAttribute('aria-invalid'); });
    if (name.value.trim().length < 2) { name.setAttribute('aria-invalid', 'true'); name.focus(); return say('Ingresá tu nombre y apellido.', 'error'); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { email.setAttribute('aria-invalid', 'true'); email.focus(); return say('Ingresá el email de tu cuenta.', 'error'); }
    var btn = $('wSubmit');
    btn.disabled = true;
    say('Enviando…');
    fetch(api + '/api/legal/arrepentimiento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.value, email: email.value, contractedOn: $('wDate').value, detail: $('wDetail').value }),
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, b: b }; }); })
      .then(function (res) {
        if (!res.ok || !res.b.success) throw new Error(res.b.error || 'No pudimos registrar el pedido.');
        msg.className = 'lg-form__msg is-ok';
        msg.innerHTML = '';
        msg.appendChild(document.createTextNode('Recibimos tu pedido. Tu código de trámite es:'));
        msg.appendChild(document.createElement('br'));
        var code = document.createElement('span');
        code.className = 'lg-code';
        code.textContent = res.b.tracking;
        msg.appendChild(code);
        msg.appendChild(document.createElement('br'));
        msg.appendChild(document.createTextNode('Te lo mandamos por email. Vamos a cancelar la suscripción y gestionar el reintegro.'));
        form.querySelectorAll('input, textarea').forEach(function (i) { i.disabled = true; });
        btn.hidden = true;
      })
      .catch(function (err) { say(err.message + ' También podés escribir a consultas@crysantem.tech.', 'error'); btn.disabled = false; });
  });
})();
