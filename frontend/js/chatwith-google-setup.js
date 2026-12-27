/* Hablaris · Integraciones: planilla y calendario de Google sin copiar IDs.
   - "Crear mi planilla": Hablaris crea en el Drive de la persona una planilla con las pestañas listas.
   - "Elegir una que ya tengo": selector oficial de Google (Hablaris solo accede a la que se elige).
   - Guarda la elección en localStorage.integrationsConfig, que es lo que lee el resumen. */
(function () {
  'use strict';
  if (!document.getElementById('sheetsCard')) return;

  var plan = '';
  try { plan = localStorage.getItem('selectedPlan') || ''; } catch (e) { /* sin storage */ }
  var EXTRA_SHEETS = { automatiza: 1, intelligence: 2 }[plan] || 0;
  var SHEET_ID_RE = /^[A-Za-z0-9_-]{20,100}$/;

  /* ------------------------------------------------------------ utilidades */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function api() { return (window.ChatWithAuth && window.ChatWithAuth.api && window.ChatWithAuth.api()) || (window.API_CONFIG && window.API_CONFIG.backendUrl) || 'https://crysantem-backend.onrender.com'; }
  function token() { try { return (window.ChatWithAuth && window.ChatWithAuth.getToken()) || localStorage.getItem('authToken') || ''; } catch (e) { return ''; } }

  function call(path, opts) {
    opts = opts || {};
    return fetch(api() + '/api/myia' + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, json: j }; });
    });
  }

  function readCfg() { try { return JSON.parse(localStorage.getItem('integrationsConfig') || '{}') || {}; } catch (e) { return {}; } }
  function writeCfg(c) { try { localStorage.setItem('integrationsConfig', JSON.stringify(c)); } catch (e) { /* sin storage */ } }
  function fullCfg() {
    var c = readCfg();
    c.sheets = c.sheets || { dbId: '', url: '', writeUsers: true, customSheets: [] };
    c.images = c.images || { uploaded: [] };
    c.gmail = c.gmail || { sender: '', replyTo: '', subject: '', template: '', sendType: 'immediate', aiSubject: true, aiBody: true, aiAttachments: false };
    c.calendar = c.calendar || { id: '', duration: 30, timezone: 'America/Argentina/Buenos_Aires', schedules: {} };
    c.functions = c.functions || { prompt: '' };
    return c;
  }
  function markDone(id) {
    if (typeof window.updateStatus === 'function') { window.updateStatus(id, 'active', 'ACTIVADO'); if (typeof window.updateProgress === 'function') window.updateProgress(); }
  }
  function businessName() { try { return (JSON.parse(localStorage.getItem('builderConfig') || '{}').businessName || '').trim(); } catch (e) { return ''; } }

  /* ------------------------------------------------------------ vuelta desde Google */
  var qs = new URLSearchParams(location.search);
  var backFromGoogle = false;
  var googleError = qs.get('error');
  if (qs.get('token') && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(qs.get('token'))) {
    try { localStorage.setItem('authToken', qs.get('token')); } catch (e) { /* sin storage */ }
    backFromGoogle = true;
  }
  if (qs.has('token') || qs.has('error')) history.replaceState(null, '', location.pathname);

  /* ------------------------------------------------------------ estilos */
  var st = el('style');
  st.textContent = '' +
    '.cw-gs{margin:0 0 20px;padding:18px;border-radius:14px;background:var(--bg-2,#0f1116);border:1px solid var(--line-2,rgba(255,255,255,.12))}' +
    '.cw-gs h4{margin:0 0 6px;font-size:1rem;color:var(--text,#fff)}' +
    '.cw-gs p{margin:0 0 14px;color:var(--muted,#a3abb8);font-size:.92rem;line-height:1.5}' +
    '.cw-gs__row{display:flex;flex-wrap:wrap;gap:10px}' +
    '.cw-gs__msg{margin:12px 0 0;min-height:1em;font-size:.88rem;color:var(--muted,#a3abb8)}' +
    '.cw-gs__msg.is-error{color:#ff8a8a}' +
    '.cw-gs__done{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}' +
    '.cw-gs__done b{color:var(--accent,#3cf29b)}' +
    '.cw-gs__tabs{margin:6px 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:6px}' +
    '.cw-gs__tabs li{padding:3px 10px;border-radius:999px;border:1px solid var(--line-2,rgba(255,255,255,.12));font-size:.8rem;color:var(--muted,#a3abb8)}' +
    '.cw-gs details{margin-top:14px}.cw-gs summary{cursor:pointer;color:var(--muted,#a3abb8);font-size:.88rem}' +
    '.cw-gs details .form-group{margin-top:10px}' +
    '.cw-gs button[disabled]{opacity:.6;cursor:wait}';
  document.head.appendChild(st);

  /* ------------------------------------------------------------ bloque de Sheets */
  var card = $('#sheetsCard .guide-card-content');
  var box = el('div', 'cw-gs');
  box.setAttribute('aria-live', 'polite');
  card.insertBefore(box, card.firstChild);

  // El campo de ID a mano queda como opción avanzada; el resto de la tarjeta manual se simplifica.
  var idInput = document.getElementById('databaseSheetId');
  var idGroup = idInput && idInput.closest('.form-group');
  var manual = el('details');
  manual.appendChild(el('summary', null, 'Tengo el link o el ID de mi planilla'));
  if (idGroup) manual.appendChild(idGroup);
  box.appendChild(manual);
  Array.prototype.forEach.call(document.querySelectorAll('#sheetsCard .help-accordion'), function (n) { n.style.display = 'none'; });
  Array.prototype.forEach.call(document.querySelectorAll('#sheetsCard .guide-card-actions .btn-secondary'), function (n) { n.style.display = 'none'; });

  var main = el('div');
  box.insertBefore(main, manual);
  var msg = el('p', 'cw-gs__msg');
  box.insertBefore(msg, manual);
  function say(text, isError) { msg.textContent = text || ''; msg.className = 'cw-gs__msg' + (isError ? ' is-error' : ''); }
  function busy(btn, on, label) { btn.disabled = on; if (label) btn.textContent = label; }

  var status = null; // { connected, sheets, drive, calendar, pickerReady }

  function connectGoogle(btn) {
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { say('La conexión con Google solo funciona en chatwith-web-vxfu.onrender.com.', true); return; }
    busy(btn, true, 'Abriendo Google…');
    var back = location.origin + location.pathname;
    fetch(api() + '/api/auth/google?state=' + encodeURIComponent(plan) + '&redirectUrl=' + encodeURIComponent(back))
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (d) { if (!d.authUrl) throw new Error('sin link'); location.href = d.authUrl; })
      .catch(function () { busy(btn, false, 'Conectar Google'); say('No pudimos abrir Google. Probá de nuevo.', true); });
  }

  function renderConnect(text) {
    main.innerHTML = '';
    main.appendChild(el('h4', null, 'Conectá Google para crear tu planilla'));
    main.appendChild(el('p', null, text || 'Con un clic Hablaris crea tu planilla lista para usar. Solo accede a la planilla que creemos o elijas: nunca al resto de tu Drive.'));
    var b = el('button', 'btn-primary', 'Conectar Google');
    b.type = 'button';
    b.addEventListener('click', function () { connectGoogle(b); });
    main.appendChild(b);
  }

  function applySheet(info, extras) {
    var c = fullCfg();
    c.sheets.dbId = info.id;
    c.sheets.tab = info.database.tab;
    c.sheets.urlGet = info.database.urlGet;
    c.sheets.urlPost = info.database.urlPost;
    c.sheets.title = info.title;
    c.sheets.url = info.url;
    c.sheets.writeUsers = true;
    c.sheets.customSheets = (extras || []).map(function (e) {
      return { title: e.title, id: e.id, tab: e.tab, urlGet: e.urlGet, urlPost: e.urlPost, type: 'manual', prompt: e.title === 'Servicios y precios' ? 'Servicios o productos con su precio y descripción.' : 'Preguntas frecuentes con su respuesta.' };
    });
    writeCfg(c);
    if (idInput) idInput.value = info.id;
    markDone('sheetsStatus');
  }

  function renderDone(info) {
    main.innerHTML = '';
    var row = el('div', 'cw-gs__done');
    var left = el('div');
    var h = el('h4');
    h.innerHTML = '<b>✓</b> ';
    h.appendChild(document.createTextNode('Planilla lista: ' + (info.title || 'tu planilla')));
    left.appendChild(h);
    var tabs = el('ul', 'cw-gs__tabs');
    var names = [info.tab].concat((info.extraTabs || []));
    names.filter(Boolean).forEach(function (t) { tabs.appendChild(el('li')).textContent = t; });
    left.appendChild(el('p', null, 'Tu asistente la lee y agrega filas ahí. Completala con tus datos cuando quieras.'));
    left.appendChild(tabs);
    row.appendChild(left);
    var actions = el('div', 'cw-gs__row');
    if (info.url) {
      var open = el('a', 'btn-secondary', 'Abrir planilla');
      open.href = info.url; open.target = '_blank'; open.rel = 'noopener';
      actions.appendChild(open);
    }
    var change = el('button', 'btn-secondary', 'Cambiar');
    change.type = 'button';
    change.addEventListener('click', function () { renderChoices(); });
    actions.appendChild(change);
    row.appendChild(actions);
    main.appendChild(row);
  }

  function createSheet(btn) {
    say('');
    busy(btn, true, 'Creando tu planilla…');
    var name = businessName();
    call('/google/sheets/create', { method: 'POST', body: { title: name ? 'Hablaris · ' + name : 'Base de datos Hablaris', extra: EXTRA_SHEETS } })
      .then(function (r) {
        if (!r.ok) throw r;
        var d = r.json.data;
        applySheet(d, d.extras);
        renderDone({ id: d.id, title: d.title, url: d.url, tab: d.database.tab, extraTabs: (d.extras || []).map(function (e) { return e.tab; }) });
        say('Listo. Ya podés seguir.');
      })
      .catch(function (r) {
        busy(btn, false, 'Crear mi planilla');
        var code = r && r.json && r.json.code;
        if (code === 'MISSING_SCOPE' || code === 'GOOGLE_NOT_CONNECTED' || code === 'GOOGLE_REVOKED') { status = { connected: false }; renderConnect('Necesitamos que aceptes el permiso de Drive para crear tu planilla. Volvé a conectar y dejá tildada la casilla.'); return; }
        say((r && r.json && r.json.error) || 'No pudimos crear la planilla. Probá de nuevo.', true);
      });
  }

  /* --- selector de Google */
  function loadPicker() {
    return new Promise(function (resolve, reject) {
      if (window.google && window.google.picker) return resolve();
      var s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.onload = function () { window.gapi.load('picker', { callback: resolve, onerror: reject }); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function useExisting(id, btn) {
    say('Revisando la planilla…');
    return call('/google/sheets/' + encodeURIComponent(id) + '/info').then(function (r) {
      if (!r.ok) throw r;
      var d = r.json.data;
      applySheet(d, []);
      renderDone({ id: d.id, title: d.title, url: d.url, tab: d.database.tab });
      say('Listo. Tu asistente va a usar la pestaña "' + d.database.tab + '".');
    }).catch(function (r) {
      if (btn) busy(btn, false, 'Elegir una que ya tengo');
      var code = r && r.json && r.json.code;
      say(code === 'SHEET_NOT_ACCESSIBLE'
        ? 'Hablaris no puede abrir esa planilla. Usá "Elegir una que ya tengo" para darle acceso solo a esa.'
        : ((r && r.json && r.json.error) || 'No pudimos revisar la planilla.'), true);
    });
  }

  function pickSheet(btn) {
    say('');
    busy(btn, true, 'Abriendo Google Drive…');
    call('/google/picker').then(function (r) {
      if (!r.ok) throw r;
      var cfg = r.json.data;
      return loadPicker().then(function () {
        var g = window.google.picker;
        var view = new g.DocsView(g.ViewId.SPREADSHEETS).setMode(g.DocsViewMode.LIST).setIncludeFolders(false);
        new g.PickerBuilder().addView(view).setOAuthToken(cfg.accessToken).setDeveloperKey(cfg.apiKey).setAppId(cfg.appId)
          .setLocale('es').setTitle('Elegí tu planilla')
          .setCallback(function (data) {
            if (data.action === g.Action.PICKED && data.docs && data.docs[0]) { useExisting(data.docs[0].id, btn); }
            else if (data.action === g.Action.CANCEL || data.action === g.Action.PICKED) { busy(btn, false, 'Elegir una que ya tengo'); }
          }).build().setVisible(true);
      });
    }).catch(function (r) {
      busy(btn, false, 'Elegir una que ya tengo');
      var code = r && r.json && r.json.code;
      if (code === 'MISSING_SCOPE') { renderConnect('Para elegir una planilla necesitamos el permiso de Drive. Volvé a conectar y dejá tildada la casilla.'); return; }
      say(code === 'PICKER_NOT_CONFIGURED' ? 'Elegir una planilla todavía no está habilitado. Podés crear una nueva o pegar el link.' : 'No pudimos abrir Google Drive. Probá de nuevo.', true);
    });
  }

  function renderChoices() {
    main.innerHTML = '';
    main.appendChild(el('h4', null, 'Tu planilla de Google'));
    main.appendChild(el('p', null, 'Es donde tu asistente guarda los pedidos y lee tus precios. Creamos una lista para usar, con las pestañas ya armadas, o elegís una que ya tengas.'));
    var row = el('div', 'cw-gs__row');
    var create = el('button', 'btn-primary', 'Crear mi planilla');
    create.type = 'button';
    create.addEventListener('click', function () { createSheet(create); });
    row.appendChild(create);
    if (status && status.pickerReady && status.drive) {
      var pick = el('button', 'btn-secondary', 'Elegir una que ya tengo');
      pick.type = 'button';
      pick.addEventListener('click', function () { pickSheet(pick); });
      row.appendChild(pick);
    }
    main.appendChild(row);
  }

  // Link o ID pegado a mano: se comprueba antes de aceptarlo.
  if (idInput) {
    var check = function () {
      var v = idInput.value.trim();
      var m = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})/.exec(v);
      if (m) v = m[1];
      if (!SHEET_ID_RE.test(v)) { if (v) say('Ese ID no parece de una planilla de Google.', true); return; }
      if (!status || !status.connected) { say('Primero conectá Google.', true); return; }
      useExisting(v);
    };
    idInput.addEventListener('change', check);
  }

  /* ------------------------------------------------------------ calendario */
  var calId = document.getElementById('calendarId');
  var calDur = document.getElementById('calendarDuration');
  var calCard = $('#calendarCard .guide-card-content');
  function saveCalendar() {
    var c = fullCfg();
    c.calendar.id = 'primary';
    c.calendar.duration = parseInt(calDur && calDur.value, 10) || 30;
    writeCfg(c);
    markDone('calendarStatus');
  }
  if (calId && calCard) {
    calId.value = 'primary';
    calId.readOnly = true;
    var lbl = calId.closest('.form-group') && calId.closest('.form-group').querySelector('.form-label');
    if (lbl) lbl.textContent = 'Calendario';
    var saved = fullCfg().calendar;
    if (calDur && saved.duration) calDur.value = String(saved.duration);
    if (saved.id) markDone('calendarStatus');
    var note = el('p', 'cw-gs__msg', 'Tu asistente agenda los turnos en tu calendario principal de Google. No tenés que copiar ningún ID.');
    calCard.insertBefore(note, calCard.firstChild);
    if (calDur) calDur.addEventListener('change', saveCalendar);
    var calBtn = $('#calendarCard .guide-card-actions .btn-primary');
    if (calBtn) calBtn.addEventListener('click', saveCalendar);
  }

  // Lo escrito en "Indicaciones para la IA" y la duración se guardan al continuar.
  var cont = document.getElementById('continueBtn');
  if (cont) cont.addEventListener('click', function () {
    var c = fullCfg();
    var p = document.getElementById('sheetsPrompt');
    if (p) c.sheets.prompt = p.value;
    if (calId && calId.value) { c.calendar.id = 'primary'; c.calendar.duration = parseInt(calDur && calDur.value, 10) || 30; }
    writeCfg(c);
  }, true);

  /* ------------------------------------------------------------ arranque */
  var existing = fullCfg().sheets;
  if (googleError) say('Google no autorizó la conexión. Podés intentar de nuevo.', true);
  if (existing.dbId) renderDone({ id: existing.dbId, title: existing.title, url: existing.url, tab: existing.tab || 'Hoja 1', extraTabs: (existing.customSheets || []).map(function (s) { return s.tab; }) });
  else main.appendChild(el('p', null, 'Revisando tu conexión con Google…'));
  if (existing.dbId) markDone('sheetsStatus');

  if (plan === 'responde' || !token()) return;
  call('/google/status').then(function (r) {
    status = r.ok ? r.json.data : { connected: false };
    if (existing.dbId) return;
    if (!status.connected) renderConnect();
    else if (!status.sheets) renderConnect('Conectaste Google, pero falta el permiso de Drive. Volvé a conectar y dejá tildada la casilla.');
    else { renderChoices(); if (backFromGoogle) say('Google quedó conectado. Ahora creá tu planilla.'); }
    if (calCard && plan !== 'asiste' && !status.calendar && status.connected) calCard.insertBefore(el('p', 'cw-gs__msg is-error', 'Falta el permiso de Calendar. Volvé a conectar Google para que el asistente pueda agendar.'), calCard.firstChild);
  }).catch(function () { if (!existing.dbId) renderConnect(); });
})();
