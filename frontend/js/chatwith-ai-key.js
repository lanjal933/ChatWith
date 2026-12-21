/* ChatWith · Tu clave de IA (sección #ia en cuenta.html)
   Cada cuenta conecta su propia clave de Google, OpenAI o Anthropic. El backend la prueba
   (lista los modelos, sin gastar), la guarda cifrada y nunca la devuelve. */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  var root = document.getElementById('aiKeyPanel');
  if (!A || !A.isLoggedIn() || !root) return;

  var HELP = {
    google: { name: 'Google Gemini', url: 'https://aistudio.google.com/apikey', place: 'Pegá tu clave de Google', where: 'Google AI Studio' },
    openai: { name: 'OpenAI', url: 'https://platform.openai.com/api-keys', place: 'sk-…', where: 'la plataforma de OpenAI' },
    anthropic: { name: 'Anthropic Claude', url: 'https://console.anthropic.com/settings/keys', place: 'sk-ant-…', where: 'la consola de Anthropic' }
  };

  var $ = function (sel) { return root.querySelector(sel); };
  var state = { saved: null, provider: 'google', testedKey: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function say(text, tone) {
    var el = $('#aiMsg');
    el.textContent = text || '';
    el.className = 'cw-ai__msg' + (tone ? ' cw-ai__msg--' + tone : '');
  }
  function busy(btn, on, label) {
    btn.disabled = on;
    if (label) btn.textContent = on ? 'Un momento…' : label;
  }

  function renderStatus() {
    var s = state.saved;
    var box = $('#aiStatus');
    var included = !!(s && s.included);
    $('#aiHint').textContent = included
      ? 'Opcional: el plan Responde ya incluye la IA. Con tu clave respondés sin cupo y le pagás la IA a tu proveedor.'
      : 'Tu asistente responde con tu propia cuenta de IA.';
    if (!s || !s.configured) {
      box.innerHTML = included
        ? '<span class="cw-pill cw-pill--ok">IA incluida</span> No tenés que configurar nada: tu asistente responde con el cupo mensual de tu plan.'
        : '<span class="cw-pill cw-pill--warn">Sin clave</span> Tu asistente no va a responder hasta que conectes una clave de IA.';
      $('#aiRemove').hidden = true;
      $('#aiChangeModel').hidden = true;
      return;
    }
    var pill = s.status === 'invalid'
      ? '<span class="cw-pill cw-pill--bad">Clave rechazada</span>'
      : '<span class="cw-pill cw-pill--ok">Conectada</span>';
    box.innerHTML = pill + ' ' + esc(s.providerName) + ' · <b>' + esc(s.model) + '</b> · termina en <code>' + esc(s.last4) + '</code>' +
      (s.status === 'invalid' ? '<br><small>El proveedor rechazó la clave' + (included ? ' y tu asistente está usando la IA incluida.' : ' y tu asistente está en pausa.') + ' Pegá una clave nueva.</small>' : '') +
      (s.status !== 'invalid' && s.lastError ? '<br><small>Último aviso del proveedor: ' + esc(s.lastError) + '</small>' : '');
    $('#aiRemove').hidden = false;
    $('#aiChangeModel').hidden = s.status === 'invalid';
  }

  function setProvider(p) {
    state.provider = p;
    state.testedKey = null;
    root.querySelectorAll('[data-provider]').forEach(function (b) {
      var on = b.dataset.provider === p;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    var h = HELP[p];
    $('#aiKey').placeholder = h.place;
    $('#aiHelp').innerHTML = 'Creala en <a href="' + h.url + '" target="_blank" rel="noopener noreferrer">' + esc(h.where) + '</a> y pegala acá. Lo que use tu asistente se cobra en tu cuenta de ' + esc(h.name) + '.';
    $('#aiModelRow').hidden = true;
    $('#aiSave').hidden = true;
    say('');
  }

  function fillModels(models, recommended, current) {
    var sel = $('#aiModel');
    sel.innerHTML = models.map(function (m) {
      return '<option value="' + esc(m) + '">' + esc(m) + (m === recommended ? ' (recomendado)' : '') + '</option>';
    }).join('');
    sel.value = current && models.indexOf(current) >= 0 ? current : (recommended || models[0]);
    $('#aiModelRow').hidden = false;
    $('#aiSave').hidden = false;
  }

  function load() {
    return A.request('/api/myia/ai-key').then(function (b) {
      state.saved = b.data;
      if (b.data && b.data.configured) setProvider(b.data.provider);
      renderStatus();
      if (b.data && b.data.ready === false) say('El guardado de claves todavía no está habilitado en el servidor.', 'warn');
    }).catch(function (e) {
      $('#aiStatus').textContent = 'No pudimos leer tu clave de IA (' + e.message + ').';
    });
  }

  root.querySelectorAll('[data-provider]').forEach(function (b) {
    b.addEventListener('click', function () { setProvider(b.dataset.provider); });
  });

  // Si cambia la clave escrita, hay que volver a probarla antes de guardar.
  $('#aiKey').addEventListener('input', function () {
    if (state.testedKey !== null) { state.testedKey = null; $('#aiModelRow').hidden = true; $('#aiSave').hidden = true; }
  });

  $('#aiTest').addEventListener('click', function () {
    var key = $('#aiKey').value.trim();
    if (!key) { say('Pegá tu clave primero.', 'bad'); return; }
    var btn = $('#aiTest');
    busy(btn, true, 'Probar clave');
    say('Probando la clave con ' + HELP[state.provider].name + '…');
    A.request('/api/myia/ai-key/test', { method: 'POST', body: JSON.stringify({ provider: state.provider, apiKey: key }) })
      .then(function (b) {
        state.testedKey = key;
        fillModels(b.models, b.recommended);
        say('La clave funciona. Elegí el modelo y guardá.', 'ok');
      })
      .catch(function (e) { say(e.message, 'bad'); })
      .then(function () { busy(btn, false, 'Probar clave'); });
  });

  $('#aiChangeModel').addEventListener('click', function () {
    var btn = $('#aiChangeModel');
    busy(btn, true, 'Cambiar modelo');
    setProvider(state.saved.provider);
    A.request('/api/myia/ai-key/models')
      .then(function (b) {
        state.testedKey = '';
        fillModels(b.models, b.recommended, state.saved.model);
        say('Elegí otro modelo y guardá. No hace falta pegar la clave de nuevo.');
      })
      .catch(function (e) { say(e.message, 'bad'); })
      .then(function () { busy(btn, false, 'Cambiar modelo'); });
  });

  $('#aiSave').addEventListener('click', function () {
    var btn = $('#aiSave');
    var body = { provider: state.provider, model: $('#aiModel').value };
    if (state.testedKey) body.apiKey = state.testedKey;
    busy(btn, true, 'Guardar');
    A.request('/api/myia/ai-key', { method: 'PUT', body: JSON.stringify(body) })
      .then(function (b) {
        state.saved = b.data;
        state.testedKey = null;
        $('#aiKey').value = '';
        $('#aiModelRow').hidden = true;
        $('#aiSave').hidden = true;
        renderStatus();
        say('Listo. Tu asistente ya responde con tu clave.', 'ok');
      })
      .catch(function (e) { say(e.message, 'bad'); })
      .then(function () { busy(btn, false, 'Guardar'); });
  });

  $('#aiRemove').addEventListener('click', function () {
    var included = !!(state.saved && state.saved.included);
    if (!window.confirm(included ? '¿Quitar tu clave de IA? Tu asistente pasa a usar la IA incluida, con el cupo de tu plan.'
      : '¿Quitar tu clave de IA? Tu asistente deja de responder hasta que cargues otra.')) return;
    A.request('/api/myia/ai-key', { method: 'DELETE' })
      .then(function (b) { state.saved = (b && b.data) || { configured: false }; renderStatus(); say('Quitamos tu clave.'); })
      .catch(function (e) { say(e.message, 'bad'); });
  });

  setProvider('google');
  load();
})();
