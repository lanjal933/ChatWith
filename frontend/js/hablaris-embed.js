/* Hablaris · Constructor del código para poner el asistente en una web.
   window.HablarisEmbed.render(contenedor, slug) arma opciones (color, lado, textos), el código de una
   línea para copiar, una vista previa en vivo y los pasos para WordPress, Tiendanube, Wix, Shopify y HTML. */
(function () {
  'use strict';

  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var SITE = { origin: local ? 'https://chatwith-web-vxfu.onrender.com' : location.origin, host: local ? 'chatwith-web-vxfu.onrender.com' : location.host };
  window.HablarisSite = window.HablarisSite || SITE;

  var COLORS = ['#3cf29b', '#2563eb', '#7c3aed', '#e11d48', '#f59e0b', '#111827'];
  var STEPS = [
    ['WordPress', 'Apariencia → Editor (o un plugin como "Insert Headers and Footers") y pegá el código antes de &lt;/body&gt;.'],
    ['Tiendanube', 'Configuración → Códigos externos → Código de seguimiento personalizado: pegalo y guardá.'],
    ['Wix', 'Configuración → Código personalizado → Agregar código → pegalo, elegí "Todas las páginas" y "Body - final".'],
    ['Shopify', 'Tienda online → Temas → Editar código → theme.liquid → pegalo antes de &lt;/body&gt;.'],
    ['Otra web o HTML', 'Pegá el código justo antes de &lt;/body&gt; en tu archivo HTML y subilo.']
  ];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function attr(s) { return String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function render(box, slug) {
    if (!box || !slug) return;
    var s = { color: COLORS[0], position: 'right', label: '¿Te ayudo?', greeting: '', open: '0' };
    var id = 'hbe' + Math.random().toString(36).slice(2, 7);

    box.innerHTML =
      '<div class="hb-embed">' +
      '<div class="hb-embed__opts">' +
      '<fieldset><legend>Color del botón</legend><div class="hb-embed__sw">' +
        COLORS.map(function (c, i) { return '<label title="' + c + '"><input type="radio" name="' + id + 'c" value="' + c + '"' + (i === 0 ? ' checked' : '') + '><span style="background:' + c + '"></span></label>'; }).join('') +
      '</div></fieldset>' +
      '<fieldset><legend>Lugar en la pantalla</legend><div class="cw-seg">' +
        '<label><input type="radio" name="' + id + 'p" value="right" checked><span>Derecha</span></label>' +
        '<label><input type="radio" name="' + id + 'p" value="left"><span>Izquierda</span></label></div></fieldset>' +
      '<div class="form-group"><label class="form-label" for="' + id + 'l">Texto del botón</label><input class="form-input" id="' + id + 'l" maxlength="40" value="¿Te ayudo?"></div>' +
      '<div class="form-group"><label class="form-label" for="' + id + 'g">Saludo que aparece solo (opcional)</label><input class="form-input" id="' + id + 'g" maxlength="90" placeholder="Hola, ¿en qué te puedo ayudar?"></div>' +
      '<div class="form-group"><label class="form-label" for="' + id + 'o">Abrir el chat solo</label><select class="form-select" id="' + id + 'o">' +
        '<option value="0">No, que lo abra la persona</option><option value="6">A los 6 segundos</option><option value="15">A los 15 segundos</option></select></div>' +
      '</div>' +
      '<div class="hb-embed__out">' +
      '<label class="form-label" for="' + id + 's">Tu código (una sola línea)</label>' +
      '<textarea class="form-textarea hb-embed__code" id="' + id + 's" rows="3" readonly></textarea>' +
      '<div class="hb-embed__actions">' +
        '<button type="button" class="btn-primary" data-act="copy">Copiar código</button>' +
        '<button type="button" class="btn-secondary" data-act="preview">Ver cómo queda</button></div>' +
      '<p class="form-hint" data-role="msg" role="status"></p>' +
      '<details class="hb-embed__steps"><summary>¿Dónde lo pego?</summary><ul>' +
        STEPS.map(function (x) { return '<li><b>' + x[0] + ':</b> ' + x[1] + '</li>'; }).join('') +
      '</ul><p class="form-hint">Después de pegarlo, recargá tu web: el botón aparece solo. Para cambiar el color o el texto, volvé acá, copiá el código nuevo y reemplazá el anterior.</p></details>' +
      '</div></div>';

    var code = box.querySelector('textarea');
    var msg = box.querySelector('[data-role="msg"]');
    var prev = box.querySelector('[data-act="preview"]');
    var previewing = false;

    function snippet() {
      var t = '<script src="' + SITE.origin + '/widget.js" data-chat="' + slug + '"';
      if (s.color !== COLORS[0]) t += ' data-color="' + s.color + '"';
      if (s.position === 'left') t += ' data-position="left"';
      if (s.label && s.label !== '¿Te ayudo?') t += ' data-label="' + attr(s.label) + '"';
      if (s.greeting) t += ' data-greeting="' + attr(s.greeting) + '"';
      if (s.open !== '0') t += ' data-open="' + s.open + '"';
      return t + ' async></script>';
    }
    function refresh() {
      code.value = snippet();
      if (previewing) startPreview();
    }
    function stopPreview() {
      if (window.Hablaris && window.Hablaris.destroy) window.Hablaris.destroy();
      var old = document.getElementById('hbPreviewScript');
      if (old) old.remove();
      previewing = false;
      prev.textContent = 'Ver cómo queda';
    }
    function startPreview() {
      if (window.Hablaris && window.Hablaris.destroy) window.Hablaris.destroy();
      var old = document.getElementById('hbPreviewScript');
      if (old) old.remove();
      var sc = document.createElement('script');
      sc.id = 'hbPreviewScript';
      sc.src = SITE.origin + '/widget.js';
      sc.setAttribute('data-chat', slug);
      sc.setAttribute('data-color', s.color);
      sc.setAttribute('data-position', s.position);
      sc.setAttribute('data-label', s.label || '¿Te ayudo?');
      if (s.greeting) sc.setAttribute('data-greeting', s.greeting);
      // Se carga la copia de esta misma página para que la vista previa funcione también en pruebas locales.
      if (local) sc.src = location.origin + '/widget.js';
      document.body.appendChild(sc);
      previewing = true;
      prev.textContent = 'Quitar vista previa';
      msg.textContent = 'Mirá el botón abajo en esta pantalla: así lo van a ver en tu web.';
    }

    box.addEventListener('input', function (e) {
      var t = e.target;
      if (t.name === id + 'c') s.color = t.value;
      else if (t.name === id + 'p') s.position = t.value;
      else if (t.id === id + 'l') s.label = t.value;
      else if (t.id === id + 'g') s.greeting = t.value;
      else if (t.id === id + 'o') s.open = t.value;
      else return;
      refresh();
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.getAttribute('data-act') === 'copy') {
        var done = function () { msg.textContent = '¡Copiado! Pegalo en tu web como indican los pasos de abajo.'; };
        if (navigator.clipboard) navigator.clipboard.writeText(code.value).then(done, function () { code.select(); });
        else { code.select(); }
      } else if (previewing) { stopPreview(); msg.textContent = ''; }
      else startPreview();
    });
    refresh();
  }

  window.HablarisEmbed = { render: render, site: SITE };
})();
