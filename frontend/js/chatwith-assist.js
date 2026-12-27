/* Hablaris · Asistencia en cada paso del flujo
   Agrega textos simples, ayudas y atajos SIN cambiar la lógica de cada página:
   escribe en los mismos campos y dispara los mismos eventos que usaría la persona. */
(function () {
  'use strict';
  var page = (location.pathname.split('/').pop() || '').toLowerCase();
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    json: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } },
  };

  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function setValue(input, value) {
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function relabel(inputId, label, hint) {
    var input = document.getElementById(inputId);
    if (!input) return;
    var group = input.closest('.form-group');
    var lab = group && group.querySelector('.form-label');
    if (lab && label) lab.textContent = label;
    if (hint && group && !group.querySelector('.cw-hint[data-for="' + inputId + '"]')) {
      var p = el('p', 'form-hint cw-hint', hint);
      p.setAttribute('data-for', inputId);
      input.insertAdjacentElement('afterend', p);
    }
  }
  function toast(msg) {
    var t = el('div', 'cw-toast', esc(msg));
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('is-out'); }, 2600);
    setTimeout(function () { t.remove(); }, 3200);
  }
  // Datos obligatorios: el botón de avanzar no hace nada hasta que estén completos.
  // Muestra el error al lado de cada campo (no con alert) y lleva al primero que falta.
  // rules: [{ id, label, min?, max?, pattern?, patternMsg?, hint? }]
  function fieldError(input, msg) {
    var group = input.closest('.form-group') || input.parentNode;
    var prev = group.querySelector('.cw-field-error[data-for="' + input.id + '"]');
    if (!msg) {
      if (prev) prev.remove();
      input.removeAttribute('aria-invalid');
      input.classList.remove('cw-invalid');
      return;
    }
    if (!prev) {
      prev = el('p', 'cw-field-error');
      prev.setAttribute('data-for', input.id);
      prev.id = 'err-' + input.id;
      prev.setAttribute('role', 'alert');
      (group.querySelector('.cw-hint[data-for="' + input.id + '"]') || input).insertAdjacentElement('afterend', prev);
    }
    prev.textContent = msg;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', prev.id);
    input.classList.add('cw-invalid');
  }
  function checkRule(r) {
    var input = document.getElementById(r.id);
    if (!input) return null;
    var v = String(input.value || '').trim();
    var msg = '';
    if (!v && r.optional) msg = '';
    else if (!v) msg = 'Completá ' + r.label.toLowerCase() + '.' + (r.hint ? ' ' + r.hint : '');
    else if (r.min && v.length < r.min) msg = r.label + ': escribí al menos ' + r.min + ' caracteres.' + (r.hint ? ' ' + r.hint : '');
    else if (r.max && v.length > r.max) msg = r.label + ': máximo ' + r.max + ' caracteres (tenés ' + v.length + ').';
    else if (r.pattern && !r.pattern.test(v)) msg = r.patternMsg || ('Revisá ' + r.label.toLowerCase() + '.');
    fieldError(input, msg);
    return msg ? input : null;
  }
  function requireFields(buttonId, rules) {
    var btn = document.getElementById(buttonId);
    if (!btn) return;
    rules.forEach(function (r) {
      var input = document.getElementById(r.id);
      // Al corregir, el error se va solo.
      if (input) input.addEventListener('input', function () { if (input.getAttribute('aria-invalid')) checkRule(r); });
    });
    // Captura: corre antes que el handler de la página y lo frena si falta algo.
    btn.addEventListener('click', function (e) {
      var bad = rules.map(checkRule).filter(Boolean);
      if (!bad.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      bad[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(function () { bad[0].focus({ preventScroll: true }); }, 250);
      toast(bad.length === 1 ? 'Falta un dato obligatorio' : 'Faltan ' + bad.length + ' datos obligatorios');
    }, true);
  }

  function slugify(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }
  var PLAN = store.get('selectedPlan') || 'responde';

  // Siempre asíncrono: así las constantes definidas más abajo (RUBROS, TONOS) ya existen.
  function ready(fn) { if (document.readyState !== 'loading') setTimeout(fn, 0); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    if (page === 'myia-builder.html') builder();
    if (page === 'myia-prompt.html') prompt();
    if (page === 'myia-integrations.html') integrations();
    if (page === 'myia-summary.html') summary();
    if (page === 'myia-payment.html') payment();
    if (page === 'myia-home.html') home();
  });

  /* ------------------------------------------------------------ Diseño */
  function builder() {
    requireFields('summaryBtn', [
      { id: 'businessName', label: 'El nombre de tu negocio', min: 2, max: 80 },
      { id: 'slug', label: 'La dirección de tu página', pattern: /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/,
        patternMsg: 'La dirección necesita 3 a 60 caracteres: letras minúsculas, números y guiones (sin guion al principio ni al final).' },
    ]);
    relabel('businessName', 'Nombre de tu negocio', 'Así lo van a ver tus clientes.');
    relabel('slug', 'Dirección de tu página', 'Se completa sola con el nombre. Solo letras, números y guiones.');
    relabel('botName', 'Nombre del asistente', 'Por ejemplo "Sofía" o "Asistente de Café Alma".');
    relabel('headerSubtitle', 'Texto debajo del nombre', 'Opcional. Por ejemplo "Respondemos al instante".');
    relabel('botAvatar', 'Foto o logo del asistente', 'Subí una imagen o pegá un link.');
    relabel('chatTheme', 'Estilo del chat');
    relabel('messageBubbleColor', 'Color de las respuestas');
    relabel('userBubbleColor', 'Color de los mensajes de tus clientes');
    relabel('backgroundType', 'Fondo de la página');
    relabel('backgroundImage', 'Imagen de fondo', 'Subí una imagen o pegá un link.');

    // Dirección automática a partir del nombre (hasta que la persona la edite a mano)
    var name = document.getElementById('businessName');
    var slug = document.getElementById('slug');
    if (name && slug) {
      var manual = !!slug.value && slug.value !== slugify(name.value);
      slug.addEventListener('input', function (e) { if (e.isTrusted) manual = !!slug.value; });
      name.addEventListener('input', function () { if (!manual) setValue(slug, slugify(name.value)); updateUrl(); });
      var preview = el('p', 'cw-url', '');
      slug.parentNode.insertBefore(preview, slug.nextSibling);
      var updateUrl = function () {
        var s = slug.value || 'tu-negocio';
        preview.innerHTML = 'Tu página va a quedar en <strong>' + location.host + '/' + esc(PLAN) + '-' + esc(s) + '</strong>';
      };
      slug.addEventListener('input', updateUrl);
      updateUrl();
    }

    // Subir imágenes sin saber qué es una URL
    [['botAvatar', 'botAvatarFile'], ['backgroundImage', 'backgroundImageFile']].forEach(function (pair) {
      var input = document.getElementById(pair[0]);
      var file = document.getElementById(pair[1]);
      if (!input || !file || input.parentNode.querySelector('.cw-upload')) return;
      var btn = el('button', 'btn-secondary cw-upload', 'Subir imagen');
      btn.type = 'button';
      btn.addEventListener('click', function () { file.click(); });
      input.insertAdjacentElement('afterend', btn);
    });

    // Combinaciones de color listas para usar
    var target = document.getElementById('messageBubbleColor');
    var group = target && target.closest('.form-group');
    if (group && !$('.cw-palettes')) {
      var PALETTES = [
        { name: 'Hablaris', bot: '#3cf29b', user: '#1d2230', bg: '#06070a' },
        { name: 'Océano', bot: '#4c8bf5', user: '#e8eefc', bg: '#0b1324' },
        { name: 'Coral', bot: '#ff7a59', user: '#2a1d1a', bg: '#140d0b' },
        { name: 'Violeta', bot: '#7c5cff', user: '#ece8ff', bg: '#0f0b1f' },
        { name: 'Claro', bot: '#111827', user: '#e5e7eb', bg: '#f7f7f5' },
      ];
      var box = el('div', 'form-group cw-palettes', '<label class="form-label">Combinaciones rápidas</label><div class="cw-chips"></div><p class="form-hint">Elegí una y ajustá los colores abajo si querés.</p>');
      PALETTES.forEach(function (p) {
        var chip = el('button', 'cw-chip cw-chip--swatch', '<i style="background:' + p.bot + '"></i><i style="background:' + p.user + '"></i><i style="background:' + p.bg + '"></i>' + esc(p.name));
        chip.type = 'button';
        chip.addEventListener('click', function () {
          [['messageBubbleColor', p.bot], ['userBubbleColor', p.user], ['backgroundColor', p.bg]].forEach(function (c) {
            var color = document.getElementById(c[0]);
            var text = document.getElementById(c[0] + 'Value');
            if (text) text.value = c[1];
            setValue(color, c[1]);
          });
          var bgType = document.getElementById('backgroundType');
          if (bgType && bgType.value !== 'solid') setValue(bgType, 'solid');
          $$('.cw-chip--swatch').forEach(function (x) { x.classList.toggle('is-on', x === chip); });
        });
        box.querySelector('.cw-chips').appendChild(chip);
      });
      group.parentNode.insertBefore(box, group);
    }
  }

  /* ------------------------------------------------------------ Instrucciones */
  var RUBROS = {
    gastronomia: { label: 'Restaurante o café', desc: 'un restaurante / café', rule: 'Si piden reservar, pedí día, horario, cantidad de personas y un nombre, y confirmá los datos antes de cerrar.' },
    salud: { label: 'Salud o consultorio', desc: 'un consultorio de salud', rule: 'No des diagnósticos ni indicaciones médicas. Ante síntomas o urgencias, recomendá consultar a un profesional o llamar a emergencias.' },
    deporte: { label: 'Gimnasio o deporte', desc: 'un gimnasio / centro deportivo', rule: 'Informá clases, horarios y planes, e invitá a una clase de prueba cuando tenga sentido.' },
    inmobiliaria: { label: 'Inmobiliaria', desc: 'una inmobiliaria', rule: 'Antes de recomendar propiedades, preguntá zona, presupuesto, tipo de propiedad y si es compra o alquiler.' },
    tienda: { label: 'Tienda online', desc: 'una tienda online', rule: 'Ayudá a encontrar productos y explicá envíos, cambios y medios de pago. No confirmes stock si no tenés el dato.' },
    servicios: { label: 'Servicios profesionales', desc: 'un estudio / servicio profesional', rule: 'Explicá los servicios y ofrecé coordinar una consulta. No des asesoramiento definitivo sin una consulta.' },
    otro: { label: 'Otro', desc: 'un negocio', rule: '' },
  };
  var TONOS = {
    amable: { label: 'Cercano', how: 'cálido y cercano, tuteando', hello: '¡Hola! Soy el asistente de {name}. ¿En qué te puedo ayudar?' },
    profesional: { label: 'Profesional', how: 'cordial y profesional, tratando de usted', hello: 'Buen día, le habla el asistente virtual de {name}. ¿En qué puedo ayudarle?' },
    divertido: { label: 'Divertido', how: 'simpático y con buena onda, tuteando, sin exagerar', hello: '¡Hola, hola! Acá el asistente de {name}. Contame, ¿qué necesitás?' },
  };

  function prompt() {
    requireFields('continueBtn', [
      { id: 'welcomeMessage', label: 'El mensaje de bienvenida', min: 5, max: 200 },
      { id: 'businessContext', label: 'La información de tu negocio', min: 30, max: 2000,
        hint: 'Contá qué ofrecés, horarios y cómo contactarte, o usá "Completar las instrucciones por mí".' },
      { id: 'systemPrompt', label: 'Las reglas extra', max: 4000, optional: true },
    ]);
    relabel('welcomeMessage', 'Primer mensaje que ven tus clientes');
    relabel('businessNameInput', 'Nombre de tu negocio');
    relabel('businessContext', 'Sobre tu negocio', 'Qué ofrecés, precios, horarios, dirección, formas de pago… Todo lo que un empleado nuevo necesitaría saber.');
    relabel('systemPrompt', 'Reglas extra (opcional)', 'Si no sabés qué poner, dejalo como está: con lo de arriba alcanza.');

    var content = $('.prompt-content');
    if (!content || $('.cw-quick')) return;
    var builderCfg = store.json('builderConfig') || {};
    var defaultName = (document.getElementById('businessNameInput') || {}).value || builderCfg.businessName || '';

    var chips = Object.keys(RUBROS).map(function (k) { return '<button type="button" class="cw-chip" data-rubro="' + k + '">' + esc(RUBROS[k].label) + '</button>'; }).join('');
    var tones = Object.keys(TONOS).map(function (k, i) { return '<button type="button" class="cw-chip' + (i === 0 ? ' is-on' : '') + '" data-tono="' + k + '">' + esc(TONOS[k].label) + '</button>'; }).join('');
    var box = el('section', 'prompt-card cw-quick',
      '<h3 class="prompt-card-title">Empezá en 1 minuto</h3>' +
      '<p class="prompt-card-description">Respondé esto y armamos las instrucciones por vos. Después podés retocar lo que quieras.</p>' +
      '<div class="form-group"><label class="form-label">¿De qué es tu negocio?</label><div class="cw-chips" data-group="rubro">' + chips + '</div></div>' +
      '<div class="form-group"><label class="form-label">¿Cómo querés que hable?</label><div class="cw-chips" data-group="tono">' + tones + '</div></div>' +
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label" for="cwName">Nombre del negocio</label><input class="form-input" id="cwName" value="' + esc(defaultName) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="cwHours">Horarios</label><input class="form-input" id="cwHours" placeholder="Ej: lunes a viernes de 9 a 18"></div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label" for="cwOffer">¿Qué ofrecés?</label><textarea class="form-textarea" id="cwOffer" rows="3" placeholder="Ej: cafés de especialidad, desayunos y meriendas. Menú del día a $9.500."></textarea></div>' +
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label" for="cwContact">Dirección o contacto</label><input class="form-input" id="cwContact" placeholder="Ej: Av. Corrientes 1234 · WhatsApp 11 5555-5555"></div>' +
      '<div class="form-group"><label class="form-label" for="cwAvoid">¿Algo que NO deba hacer?</label><input class="form-input" id="cwAvoid" placeholder="Ej: no dar precios de catering"></div>' +
      '</div>' +
      '<button type="button" class="btn-primary" id="cwGenerate">Completar las instrucciones por mí</button>');
    content.insertBefore(box, content.firstChild);

    var state = { rubro: null, tono: 'amable' };
    box.addEventListener('click', function (e) {
      var chip = e.target.closest('.cw-chip');
      if (!chip) return;
      var groupName = chip.parentNode.getAttribute('data-group');
      $$('.cw-chip', chip.parentNode).forEach(function (c) { c.classList.toggle('is-on', c === chip); });
      state[groupName] = chip.getAttribute('data-' + groupName);
    });

    $('#cwGenerate').addEventListener('click', function () {
      var name = $('#cwName').value.trim() || 'tu negocio';
      var r = RUBROS[state.rubro || 'otro'];
      var t = TONOS[state.tono];
      var hours = $('#cwHours').value.trim();
      var offer = $('#cwOffer').value.trim();
      var contact = $('#cwContact').value.trim();
      var avoid = $('#cwAvoid').value.trim();

      var context = name + ' es ' + r.desc + '.' +
        (offer ? '\nQué ofrecemos: ' + offer : '') +
        (hours ? '\nHorarios: ' + hours + '.' : '') +
        (contact ? '\nDirección y contacto: ' + contact + '.' : '');
      var rules = [
        'Sos el asistente virtual de ' + name + '. Hablás en español, de forma ' + t.how + '.',
        'Respondé corto y claro, con la información del negocio. Si algo no lo sabés, decilo y ofrecé ' + (contact ? 'el contacto: ' + contact : 'que la persona deje sus datos') + '.',
        'Nunca inventes precios, stock, horarios ni disponibilidad.',
        r.rule,
        avoid ? 'No hagas esto: ' + avoid + '.' : '',
      ].filter(Boolean).join('\n');

      setValue(document.getElementById('businessNameInput'), name);
      setValue(document.getElementById('welcomeMessage'), t.hello.replace('{name}', name).slice(0, 200));
      setValue(document.getElementById('businessContext'), context);
      setValue(document.getElementById('systemPrompt'), rules);
      toast('Listo: completamos las instrucciones. Revisalas abajo.');
      var first = document.getElementById('welcomeMessage');
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  /* ------------------------------------------------------------ Integraciones */
  function integrations() {
    relabel('databaseSheetId', null, 'Podés pegar el link completo de tu planilla: sacamos el ID solo.');
    relabel('calendarId', null, 'Si usás tu calendario principal, escribí "primary".');

    var sheet = document.getElementById('databaseSheetId');
    if (sheet) {
      var grab = function () {
        var m = /\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/.exec(sheet.value);
        if (m && sheet.value !== m[1]) { setValue(sheet, m[1]); toast('Detectamos el ID de tu planilla.'); }
      };
      sheet.addEventListener('paste', function () { setTimeout(grab, 0); });
      sheet.addEventListener('blur', grab);
    }
    var cal = document.getElementById('calendarId');
    if (cal) {
      var grabCal = function () {
        var m = /[?&]src=([^&]+)/.exec(cal.value);
        if (m) { setValue(cal, decodeURIComponent(m[1])); toast('Detectamos el ID de tu calendario.'); }
      };
      cal.addEventListener('paste', function () { setTimeout(grabCal, 0); });
      cal.addEventListener('blur', grabCal);
    }

    // Paso opcional: se puede saltear y conectar después
    var section = $('.guide-section') || $('.integrations-container');
    if (section && !$('.cw-skip')) {
      var skip = el('div', 'cw-skip',
        '<div><strong>Este paso es opcional.</strong> Tu asistente ya puede responder con lo que escribiste en Instrucciones. ' +
        'Conectá Google solo si querés que lea planillas o agende turnos. Podés hacerlo después desde "Editar".</div>' +
        '<button type="button" class="btn-secondary" id="cwSkip">Saltear por ahora →</button>');
      section.parentNode.insertBefore(skip, section);
      $('#cwSkip').addEventListener('click', function () {
        if (!store.get('integrationsConfig')) {
          store.set('integrationsConfig', JSON.stringify({
            sheets: { dbId: '', url: '', writeUsers: false, customSheets: [] }, images: { uploaded: [] },
            gmail: { sender: '', replyTo: '', subject: '', template: '', sendType: 'immediate', aiSubject: true, aiBody: true, aiAttachments: false },
            calendar: { id: '', duration: 30, timezone: 'America/Argentina/Buenos_Aires', schedules: {} }, functions: { prompt: '' },
          }));
        }
        location.href = 'myia-summary.html';
      });
    }
  }

  /* ------------------------------------------------------------ Revisar */
  function summary() {
    var footer = $('.summary-footer');
    if (!footer || $('.cw-next')) return;
    var coworker = store.get('coworkerSkipOAuth') === 'true';
    var note = el('div', 'cw-next', coworker
      ? '<strong>Listo para publicar.</strong> Como coworker, tu asistente queda activo al guardar.'
      : '<strong>¿Qué sigue?</strong> Guardamos tu asistente y pasás a activarlo con Mercado Pago. ' +
        'Hasta que se confirme el pago queda guardado en "Mis asistentes", así que no perdés nada.');
    footer.parentNode.insertBefore(note, footer);
  }

  /* ------------------------------------------------------------ Activar (pago) */
  function payment() {
    var email = document.getElementById('payerEmail');
    var known = store.get('userEmail');
    if (email && !email.value && known) setValue(email, known);
    relabel('payerEmail', 'Email de tu cuenta de Mercado Pago', 'Si pagás con otra cuenta de Mercado Pago, cambialo.');

    var back = $('.payment-header .btn-secondary, .header-right a.btn-secondary');
    if (back) { back.textContent = 'Pagar más tarde'; back.setAttribute('href', 'myia-home.html'); }

    var btn = document.getElementById('mercadopagoBtn');
    if (btn && !$('.cw-trust')) {
      var minimum = { responde: 3, asiste: 3, automatiza: 6 }[PLAN];
      var list = el('ul', 'cw-trust',
        '<li>El pago lo procesa Mercado Pago: nosotros no vemos ni guardamos datos de tu tarjeta.</li>' +
        '<li>Tu asistente se activa solo, apenas Mercado Pago confirma el pago.</li>' +
        '<li>Cada cobro queda registrado en <a href="cuenta.html">Mi cuenta</a>.</li>' +
        (minimum ? '<li>Permanencia mínima del plan: ' + minimum + ' meses.</li>' : ''));
      btn.insertAdjacentElement('afterend', list);
    }
  }

  /* ------------------------------------------------------------ Mis asistentes */
  function home() {
    var grid = document.getElementById('appsGrid');
    if (!grid) return;
    var decorate = function () {
      $$('.app-card', grid).forEach(function (card) {
        if (card.querySelector('.cw-share-btn')) return;
        var slugEl = card.querySelector('.app-card-slug');
        var m = slugEl && /\/([a-z0-9-]+)\s*$/.exec(slugEl.textContent);
        var actions = card.querySelector('.app-card-actions');
        if (!m || !actions || /^borrador-/.test(m[1])) return;
        var b = el('button', 'btn-secondary cw-share-btn', 'Compartir e instalar');
        b.type = 'button';
        b.addEventListener('click', function () { openShare(m[1], (card.querySelector('.app-card-title') || {}).textContent || ''); });
        actions.insertBefore(b, actions.firstChild);
      });
    };
    new MutationObserver(decorate).observe(grid, { childList: true, subtree: true });
    decorate();
  }

  function openShare(slug, name) {
    var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    var url = (local ? 'https://chatwith-web-vxfu.onrender.com' : location.origin) + '/' + slug;
    var dlg = el('dialog', 'cw-dialog',
      '<form method="dialog" class="cw-dialog__close"><button aria-label="Cerrar">×</button></form>' +
      '<h2>Compartí ' + esc(name || 'tu asistente') + '</h2>' +
      '<div class="cw-share">' +
      '  <section><h3>Link directo</h3><p>Para Instagram, WhatsApp, Google Maps o donde quieras.</p>' +
      '    <div class="cw-copy"><input readonly value="' + esc(url) + '"><button type="button" class="btn-primary" data-copy="' + esc(url) + '">Copiar</button></div>' +
      '    <div class="cw-share__row"><a class="btn-secondary" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent('Escribinos por acá y te respondemos al instante: ' + url) + '">Compartir por WhatsApp</a>' +
      '    <a class="btn-secondary" target="_blank" rel="noopener" href="' + esc(url) + '">Abrir</a></div></section>' +
      '  <section><h3>Código QR</h3><p>Imprimilo en el local, en la carta o en tu vidriera.</p><div class="cw-qr" id="cwQr"></div></section>' +
      '  <section class="cw-share__wide"><h3>Ponelo en tu página web</h3>' +
      '    <p>Elegí cómo se ve el botón, copiá una sola línea y pegala en tu web. Funciona en WordPress, Tiendanube, Wix, Shopify y cualquier sitio.</p>' +
      '    <div id="cwEmbed"></div></section>' +
      '</div>');
    document.body.appendChild(dlg);
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.addEventListener('click', function (e) {
      var c = e.target.closest('[data-copy]');
      if (c) {
        (navigator.clipboard ? navigator.clipboard.writeText(c.getAttribute('data-copy')) : Promise.reject()).then(function () {
          c.textContent = '¡Copiado!';
          setTimeout(function () { c.textContent = c.getAttribute('data-copy').indexOf('<script') === 0 ? 'Copiar código' : 'Copiar'; }, 1600);
        }).catch(function () { c.previousElementSibling.select(); });
      }
      if (e.target === dlg) dlg.close();
    });
    dlg.showModal();
    loadEmbed(function () { window.HablarisEmbed.render(document.getElementById('cwEmbed'), slug); });
    loadQr(function () {
      try { new window.QRCode(document.getElementById('cwQr'), { text: url, width: 168, height: 168, colorDark: '#06070a', colorLight: '#ffffff' }); }
      catch (e) { document.getElementById('cwQr').textContent = 'No se pudo generar el QR.'; }
    });
  }

  function loadEmbed(cb) {
    if (window.HablarisEmbed) return cb();
    var s = document.createElement('script');
    s.src = 'js/hablaris-embed.js?v=20261227a';
    s.onload = cb;
    s.onerror = function () { var b = document.getElementById('cwEmbed'); if (b) b.textContent = 'No se pudo cargar el generador de código. Recargá la página.'; };
    document.head.appendChild(s);
  }

  function loadQr(cb) {
    if (window.QRCode) return cb();
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = cb;
    s.onerror = function () { var q = document.getElementById('cwQr'); if (q) q.textContent = 'No se pudo cargar el generador de QR.'; };
    document.head.appendChild(s);
  }

  // El panel de cada asistente reusa el mismo diálogo.
  window.ChatWithShare = openShare;
})();
