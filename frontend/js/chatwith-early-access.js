/* Hablaris · Acceso anticipado en "Elegí tu plan".
   Tapa la página con un modal que invita a pedir acceso. Quien tiene la clave la escribe
   en la sección oculta ("Tengo una clave"); el servidor la valida (EARLY_ACCESS_CODE en Render)
   y el navegador recuerda que ya pasó. */
(function () {
  'use strict';
  var KEY = 'cw_early_access_v1';
  var WHATSAPP = 'https://wa.me/13237093568?text=' + encodeURIComponent('Hola! Quiero solicitar el acceso anticipado a Hablaris.');

  try { if (localStorage.getItem(KEY) === '1') return; } catch (e) { /* sin storage: se muestra */ }

  var CSS = '' +
    '.cw-ea{position:fixed;inset:0;z-index:10050;display:grid;place-items:center;padding:16px;background:rgba(4,6,9,.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);animation:cwEaIn .25s ease-out}' +
    '.cw-ea__card{position:relative;width:100%;max-width:440px;padding:32px 28px 24px;border-radius:22px;background:linear-gradient(180deg,#11141b,#0b0d12);border:1px solid rgba(255,255,255,.1);box-shadow:0 40px 90px -30px rgba(0,0,0,.9),0 0 0 1px rgba(60,242,155,.06) inset;color:#e9ecf1;font:15px/1.55 Inter,system-ui,sans-serif;text-align:center;animation:cwEaUp .35s cubic-bezier(.2,.8,.2,1)}' +
    '.cw-ea__badge{display:inline-flex;align-items:center;gap:6px;margin:0 0 14px;padding:5px 12px;border-radius:999px;background:rgba(60,242,155,.12);border:1px solid rgba(60,242,155,.4);color:#3cf29b;font:600 12px/1 Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase}' +
    '.cw-ea__badge::before{content:"";width:6px;height:6px;border-radius:50%;background:#3cf29b;box-shadow:0 0 10px #3cf29b}' +
    '.cw-ea h2{margin:0 0 10px;font:600 24px/1.25 Sora,Inter,system-ui,sans-serif;letter-spacing:-.01em;color:#fff;text-wrap:balance}' +
    '.cw-ea p{margin:0 0 22px;color:#a3abb8}' +
    '.cw-ea__cta{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:14px 18px;border-radius:999px;background:#3cf29b;color:#04140c;font:600 15px/1 Inter,system-ui,sans-serif;text-decoration:none;border:0;cursor:pointer;transition:transform .15s,box-shadow .15s}' +
    '.cw-ea__cta:hover{transform:translateY(-1px);box-shadow:0 10px 30px -10px rgba(60,242,155,.6)}' +
    '.cw-ea__cta svg{width:18px;height:18px;fill:currentColor}' +
    '.cw-ea__more{display:flex;justify-content:space-between;gap:12px;margin-top:18px;font-size:13px}' +
    '.cw-ea__more a,.cw-ea__more button{background:none;border:0;padding:4px 0;color:#6f7785;font:inherit;cursor:pointer;text-decoration:none}' +
    '.cw-ea__more a:hover,.cw-ea__more button:hover{color:#e9ecf1}' +
    '.cw-ea__key{display:none;margin-top:16px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08);text-align:left}' +
    '.cw-ea__key.is-open{display:block;animation:cwEaIn .2s ease-out}' +
    '.cw-ea__key label{display:block;margin-bottom:6px;font-size:13px;color:#a3abb8}' +
    '.cw-ea__row{display:flex;gap:8px}' +
    '.cw-ea__row input{flex:1;min-width:0;padding:11px 14px;border-radius:12px;background:#0d1016;border:1px solid rgba(255,255,255,.14);color:#fff;font:15px Inter,system-ui,sans-serif}' +
    '.cw-ea__row input:focus{outline:none;border-color:#3cf29b;box-shadow:0 0 0 4px rgba(60,242,155,.14)}' +
    '.cw-ea__row button{padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#e9ecf1;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}' +
    '.cw-ea__row button:disabled{opacity:.5;cursor:wait}' +
    '.cw-ea__msg{min-height:18px;margin:8px 0 0!important;font-size:13px;color:#ff8a8a!important;text-align:left}' +
    '.cw-ea :focus-visible{outline:2px solid #3cf29b;outline-offset:2px}' +
    '.cw-ea.is-out{animation:cwEaOut .2s ease-in forwards}' +
    '@keyframes cwEaIn{from{opacity:0}to{opacity:1}}@keyframes cwEaOut{to{opacity:0}}' +
    '@keyframes cwEaUp{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){.cw-ea,.cw-ea__card,.cw-ea__key.is-open,.cw-ea.is-out{animation:none}}' +
    '@media (max-width:480px){.cw-ea__card{padding:26px 20px 20px}.cw-ea h2{font-size:21px}}';

  function api() {
    return (window.ChatWithAuth && window.ChatWithAuth.api && window.ChatWithAuth.api()) ||
      (window.API_CONFIG && window.API_CONFIG.backendUrl) || 'https://crysantem-backend.onrender.com';
  }

  function mount() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var box = document.createElement('div');
    box.className = 'cw-ea';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'cwEaTitle');
    box.innerHTML =
      '<div class="cw-ea__card">' +
        '<span class="cw-ea__badge">Acceso anticipado</span>' +
        '<h2 id="cwEaTitle">Solicitá el acceso anticipado y ahorrá dinero en 3 meses de uso</h2>' +
        '<p>Estamos sumando los primeros negocios. Escribinos y te damos acceso con precio especial.</p>' +
        '<a class="cw-ea__cta" id="cwEaContact" href="' + WHATSAPP + '" target="_blank" rel="noopener">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.6 2.1 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z"/></svg>' +
          'Contactar</a>' +
        '<div class="cw-ea__more">' +
          '<a href="index.html">← Volver al inicio</a>' +
          '<button type="button" id="cwEaToggle" aria-expanded="false" aria-controls="cwEaKey">Tengo una clave</button>' +
        '</div>' +
        '<form class="cw-ea__key" id="cwEaKey" novalidate>' +
          '<label for="cwEaCode">Clave de acceso</label>' +
          '<div class="cw-ea__row"><input id="cwEaCode" type="password" autocomplete="off" maxlength="200" required>' +
          '<button type="submit" id="cwEaGo">Entrar</button></div>' +
          '<p class="cw-ea__msg" id="cwEaMsg" role="status" aria-live="polite"></p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(box);
    var prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    var key = box.querySelector('#cwEaKey');
    var toggle = box.querySelector('#cwEaToggle');
    var input = box.querySelector('#cwEaCode');
    var go = box.querySelector('#cwEaGo');
    var msg = box.querySelector('#cwEaMsg');

    toggle.addEventListener('click', function () {
      var open = key.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      if (open) input.focus();
    });

    key.addEventListener('submit', function (e) {
      e.preventDefault();
      var code = input.value.trim();
      if (!code) { msg.textContent = 'Escribí la clave.'; input.focus(); return; }
      go.disabled = true;
      msg.textContent = '';
      fetch(api() + '/api/myia/early-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code }),
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.d.error || 'No pudimos validar la clave.');
          try { localStorage.setItem(KEY, '1'); } catch (err) { /* sin storage: pasa solo esta vez */ }
          box.classList.add('is-out');
          document.body.style.overflow = prevOverflow;
          setTimeout(function () { box.remove(); }, 200);
        })
        .catch(function (err) {
          go.disabled = false;
          msg.textContent = err && err.message && err.message !== 'Failed to fetch' ? err.message : 'No pudimos conectar. Probá de nuevo.';
          input.select();
        });
    });

    // El foco queda dentro del modal mientras está abierto.
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(box.querySelectorAll('a,button,input'), function (el) { return el.offsetParent !== null && !el.disabled; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    box.querySelector('#cwEaContact').focus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
