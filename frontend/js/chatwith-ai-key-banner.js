/* Hablaris · Aviso sobre la clave de IA (Mis asistentes y Revisar).
   Con la IA incluida la clave propia es opcional: solo se avisa si la clave cargada fue rechazada.
   Sin IA incluida en el servidor, sin clave el asistente no responde y se avisa. */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  if (!A || !A.isLoggedIn() || typeof fetch !== 'function') return;

  var CSS = '.cw-aikey-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:900;display:flex;align-items:center;gap:14px;' +
    'max-width:min(640px,calc(100vw - 32px));padding:12px 16px;border-radius:14px;background:#1d2230;border:1px solid rgba(255,181,71,.35);' +
    'color:#f2f4f7;font:500 .9rem/1.45 Inter,system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.45)}' +
    '.cw-aikey-bar a{flex:none;color:#06140c;background:#3cf29b;padding:8px 14px;border-radius:999px;font-weight:700;text-decoration:none}' +
    '.cw-aikey-bar button{flex:none;background:none;border:0;color:#8e97a6;font-size:1.2rem;cursor:pointer;padding:0 2px}' +
    '@media (max-width:640px){.cw-aikey-bar{bottom:84px}}@media (max-width:520px){.cw-aikey-bar{flex-wrap:wrap}}';

  function show(text) {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    var bar = document.createElement('div');
    bar.className = 'cw-aikey-bar';
    bar.setAttribute('role', 'status');
    var msg = document.createElement('span');
    msg.textContent = text;
    var link = document.createElement('a');
    link.href = 'cuenta.html#ia';
    link.textContent = 'Conectar clave';
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Cerrar aviso');
    close.textContent = '×';
    close.addEventListener('click', function () { bar.remove(); });
    bar.appendChild(msg);
    bar.appendChild(link);
    bar.appendChild(close);
    document.body.appendChild(bar);
  }

  function check() {
    A.request('/api/myia/ai-key').then(function (b) {
      var d = b && b.data;
      if (!d) return;
      if (d.configured && d.status === 'invalid') {
        show(d.included ? 'El proveedor rechazó tu clave de IA. Mientras tanto tu asistente usa la IA incluida, con el cupo de tu plan.'
          : 'El proveedor rechazó tu clave de IA y tu asistente está en pausa.');
      } else if (!d.configured && !d.included) show('Tu asistente necesita tu propia clave de IA (Google, OpenAI o Anthropic) para responder.');
    }).catch(function () { /* sin aviso si la API no responde */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check);
  else check();
})();
