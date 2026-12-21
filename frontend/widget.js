/* ChatWith · Widget para instalar el asistente en cualquier web.
   <script src="https://crysantem.tech/widget.js" data-chat="asiste-mi-negocio" async></script>
   Opcionales: data-color="#3cf29b"  data-position="left"  data-label="¿Te ayudo?" */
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
  var origin = new URL(me.src, location.href).origin;

  var css = '' +
    '.cw-w-btn{position:fixed;bottom:20px;' + side + ':20px;z-index:2147483000;display:flex;align-items:center;gap:10px;padding:12px 18px 12px 14px;border:0;border-radius:999px;background:' + color + ';color:#04140c;font:600 15px/1 system-ui,sans-serif;box-shadow:0 12px 32px -10px rgba(0,0,0,.45);cursor:pointer;transition:transform .3s cubic-bezier(.22,1,.36,1)}' +
    '.cw-w-btn:hover{transform:translateY(-2px)}' +
    '.cw-w-btn svg{width:22px;height:22px;fill:currentColor}' +
    '.cw-w-panel{position:fixed;bottom:84px;' + side + ':20px;z-index:2147483000;width:380px;height:600px;max-height:calc(100vh - 110px);border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 30px 80px -20px rgba(0,0,0,.5);opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;transition:opacity .25s,transform .35s cubic-bezier(.22,1,.36,1)}' +
    '.cw-w-panel.is-open{opacity:1;transform:none;pointer-events:auto}' +
    '.cw-w-panel iframe{width:100%;height:100%;border:0}' +
    '@media (max-width:520px){.cw-w-panel{inset:0;width:auto;height:auto;max-height:none;border-radius:0}.cw-w-panel.is-open~.cw-w-btn{bottom:auto;top:12px}}';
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

  var loaded = false;
  btn.addEventListener('click', function () {
    if (!loaded) {
      var frame = document.createElement('iframe');
      frame.src = origin + '/' + slug;
      frame.title = 'Chat';
      frame.allow = 'clipboard-write';
      panel.appendChild(frame);
      loaded = true;
    }
    var open = panel.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('span').textContent = open ? 'Cerrar' : label;
  });

  function mount() { document.body.appendChild(panel); document.body.appendChild(btn); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
