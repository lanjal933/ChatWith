/* Hablaris · Widget para instalar el asistente en cualquier web (una sola línea).
   <script src="https://TU-DOMINIO/widget.js" data-chat="asiste-mi-negocio" async></script>
   Opcionales:
     data-color="#3cf29b"     color del botón
     data-position="left"     lado (right por defecto)
     data-label="¿Te ayudo?"  texto del botón
     data-greeting="Hola, ¿en qué te ayudo?"  globito de saludo (se muestra a los 4 s)
     data-open="6"            abrir solo a los N segundos (una vez por visita, no en celulares)
   API: window.Hablaris.open() / close() / toggle() / destroy() */
(function () {
  'use strict';
  var me = document.currentScript || document.querySelector('script[src*="widget.js"][data-chat]');
  if (!me || window.__chatwithWidget) return;
  var slug = (me.getAttribute('data-chat') || '').replace(/[^a-z0-9-]/gi, '');
  if (!slug) return;
  window.__chatwithWidget = true;

  var color = /^#[0-9a-f]{3,8}$/i.test(me.getAttribute('data-color') || '') ? me.getAttribute('data-color') : '#3cf29b';
  var side = me.getAttribute('data-position') === 'left' ? 'left' : 'right';
  var label = (me.getAttribute('data-label') || '¿Te ayudo?').slice(0, 40);
  var greeting = (me.getAttribute('data-greeting') || '').slice(0, 90);
  var openAfter = parseInt(me.getAttribute('data-open'), 10);
  var origin = new URL(me.src, location.href).origin;
  var SEEN = 'hablaris_w_' + slug;

  var css = '' +
    '.cw-w-btn{position:fixed;bottom:20px;' + side + ':20px;z-index:2147483000;display:flex;align-items:center;gap:10px;padding:12px 18px 12px 14px;border:0;border-radius:999px;background:' + color + ';color:#04140c;font:600 15px/1 system-ui,sans-serif;box-shadow:0 12px 32px -10px rgba(0,0,0,.45);cursor:pointer;transition:transform .3s cubic-bezier(.22,1,.36,1)}' +
    '.cw-w-btn:hover{transform:translateY(-2px)}' +
    '.cw-w-btn:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #04140c}' +
    '.cw-w-btn svg{width:22px;height:22px;fill:currentColor}' +
    '.cw-w-hi{position:fixed;bottom:78px;' + side + ':20px;z-index:2147483000;max-width:240px;padding:12px 30px 12px 14px;border-radius:16px;background:#fff;color:#14171c;font:500 14px/1.4 system-ui,sans-serif;box-shadow:0 14px 36px -12px rgba(0,0,0,.4);cursor:pointer;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .3s,transform .3s}' +
    '.cw-w-hi.is-on{opacity:1;transform:none;pointer-events:auto}' +
    '.cw-w-hi button{position:absolute;top:4px;right:6px;border:0;background:none;color:#6b7280;font-size:18px;line-height:1;cursor:pointer}' +
    '.cw-w-panel{position:fixed;bottom:84px;' + side + ':20px;z-index:2147483000;width:380px;height:600px;max-height:calc(100vh - 110px);border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 30px 80px -20px rgba(0,0,0,.5);opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;transition:opacity .25s,transform .35s cubic-bezier(.22,1,.36,1)}' +
    '.cw-w-panel.is-open{opacity:1;transform:none;pointer-events:auto}' +
    '.cw-w-panel iframe{width:100%;height:100%;border:0}' +
    '@media (max-width:520px){.cw-w-panel{inset:0;width:auto;height:auto;max-height:none;border-radius:0}.cw-w-panel.is-open~.cw-w-btn{bottom:auto;top:12px}.cw-w-hi{max-width:calc(100vw - 100px)}}' +
    '@media (prefers-reduced-motion:reduce){.cw-w-btn,.cw-w-panel,.cw-w-hi{transition:none}}';
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var panel = document.createElement('div');
  panel.className = 'cw-w-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Chat');
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cw-w-btn';
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-5 4v-4H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z"/></svg><span></span>';
  btn.querySelector('span').textContent = label;

  var hi = null;
  if (greeting) {
    hi = document.createElement('div');
    hi.className = 'cw-w-hi';
    hi.setAttribute('role', 'status');
    hi.textContent = greeting;
    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'Cerrar saludo');
    x.textContent = '×';
    x.addEventListener('click', function (e) { e.stopPropagation(); hideHi(); });
    hi.appendChild(x);
    hi.addEventListener('click', function () { setOpen(true); });
  }
  function hideHi() { if (hi) hi.classList.remove('is-on'); }

  var loaded = false;
  function setOpen(want) {
    var open = panel.classList.contains('is-open');
    if (want === open) return;
    if (want && !loaded) {
      var frame = document.createElement('iframe');
      frame.src = origin + '/' + slug;
      frame.title = 'Chat';
      frame.allow = 'clipboard-write';
      panel.appendChild(frame);
      loaded = true;
    }
    panel.classList.toggle('is-open', want);
    btn.setAttribute('aria-expanded', String(want));
    btn.querySelector('span').textContent = want ? 'Cerrar' : label;
    if (want) hideHi();
    try { sessionStorage.setItem(SEEN, '1'); } catch (e) { /* sin storage */ }
  }
  btn.addEventListener('click', function () { setOpen(!panel.classList.contains('is-open')); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel.classList.contains('is-open')) { setOpen(false); btn.focus(); }
  });

  var timers = [];
  function mount() {
    document.body.appendChild(panel);
    if (hi) document.body.appendChild(hi);
    document.body.appendChild(btn);
    var seen = false;
    try { seen = sessionStorage.getItem(SEEN) === '1'; } catch (e) { /* sin storage */ }
    if (hi && !seen) timers.push(setTimeout(function () { if (!panel.classList.contains('is-open')) hi.classList.add('is-on'); }, 4000));
    if (openAfter > 0 && !seen && window.innerWidth > 520) timers.push(setTimeout(function () { setOpen(true); }, Math.min(openAfter, 120) * 1000));
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  window.Hablaris = {
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    toggle: function () { setOpen(!panel.classList.contains('is-open')); },
    destroy: function () {
      timers.forEach(clearTimeout);
      [panel, hi, btn, style].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
      window.__chatwithWidget = false;
    }
  };
})();
