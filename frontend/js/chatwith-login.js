/* ChatWith · Página de acceso (ingresar.html) */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  var params = new URLSearchParams(location.search);
  var next = A.safeNext(params.get('next') || 'myia-home.html');
  var $ = function (id) { return document.getElementById(id); };

  function go() { location.replace(next); }

  // 1) Vuelta del login con Google: ?token=...
  var oauthToken = params.get('token');
  if (oauthToken) {
    A.saveSession(oauthToken);
    history.replaceState({}, '', 'ingresar.html?next=' + encodeURIComponent(next));
    return go();
  }
  // 2) Ya tiene sesión
  if (A.isLoggedIn()) return go();

  if (params.get('error')) showAlert('No pudimos completar el ingreso con Google. Probá de nuevo.');
  if (/myia-payment/.test(next)) $('authLead').textContent = 'Ingresá o creá tu cuenta para continuar con el pago. Tu suscripción queda asociada a ella.';

  function showAlert(msg, ok) {
    var el = $('authAlert');
    el.textContent = msg;
    el.className = 'cw-auth__alert' + (ok ? ' is-ok' : '');
    el.hidden = !msg;
  }

  function busy(form, on) {
    var btn = form.querySelector('[type="submit"]');
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = 'Un momento…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }

  function show(panel) {
    document.querySelectorAll('.cw-auth__form').forEach(function (f) { f.hidden = f.dataset.panel !== panel; });
    document.querySelectorAll('.cw-auth__tab').forEach(function (t) {
      var on = t.dataset.tab === (panel === 'code' ? 'login' : panel);
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    $('authTitle').textContent = panel === 'register' ? 'Creá tu cuenta' : 'Ingresá a tu cuenta';
    showAlert('');
  }

  document.querySelectorAll('.cw-auth__tab').forEach(function (t) {
    t.addEventListener('click', function () { show(t.dataset.tab); });
  });
  $('useCodeBtn').addEventListener('click', function () { $('codeEmail').value = $('loginEmail').value; show('code'); });
  $('backToPasswordBtn').addEventListener('click', function () { show('login'); });
  if (params.get('modo') === 'registro') show('register');

  function finish(body) {
    if (!body || !body.token) throw new Error('Respuesta inválida del servidor');
    A.saveSession(body.token, body.user);
    go();
  }

  function friendly(err) {
    if (err.status === 401) return 'Email o contraseña incorrectos.';
    if (err.status === 429) return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
    if (!err.status) return 'No hay conexión con el servidor. Revisá tu internet y probá de nuevo.';
    return err.message;
  }

  var emailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); };

  // Google
  $('googleBtn').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    var back = location.origin + '/ingresar.html?next=' + encodeURIComponent(next);
    A.request('/api/auth/google?redirectUrl=' + encodeURIComponent(back))
      .then(function (b) { if (!b.authUrl) throw new Error('Sin URL de Google'); location.href = b.authUrl; })
      .catch(function (e) { btn.disabled = false; showAlert(friendly(e)); });
  });

  // Ingresar con contraseña
  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = this, email = $('loginEmail').value.trim(), password = $('loginPassword').value;
    if (!emailOk(email)) return showAlert('Ingresá un email válido.');
    if (!password) return showAlert('Ingresá tu contraseña.');
    busy(form, true);
    A.request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: email, password: password }) })
      .then(finish)
      .catch(function (err) { busy(form, false); showAlert(friendly(err)); });
  });

  // Código por email (2 pasos)
  var codeSent = false;
  $('codeForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = this, email = $('codeEmail').value.trim();
    if (!emailOk(email)) return showAlert('Ingresá un email válido.');
    busy(form, true);
    if (!codeSent) {
      A.request('/api/auth/email/request-code', { method: 'POST', body: JSON.stringify({ email: email }) })
        .then(function () {
          codeSent = true; busy(form, false);
          $('codeGroup').hidden = false; $('codeSubmit').textContent = 'Ingresar';
          $('codeValue').focus();
          showAlert('Te enviamos un código a ' + email + '.', true);
        })
        .catch(function (err) { busy(form, false); showAlert(friendly(err)); });
    } else {
      var code = $('codeValue').value.trim();
      if (!/^\d{6}$/.test(code)) { busy(form, false); return showAlert('El código tiene 6 números.'); }
      A.request('/api/auth/email/verify-code', { method: 'POST', body: JSON.stringify({ email: email, code: code }) })
        .then(finish)
        .catch(function (err) { busy(form, false); showAlert(err.status === 400 ? 'Código incorrecto o vencido.' : friendly(err)); });
    }
  });

  // Crear cuenta
  $('registerForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = this;
    var name = $('regName').value.trim(), email = $('regEmail').value.trim(), password = $('regPassword').value;
    if (!name) return showAlert('Ingresá tu nombre.');
    if (!emailOk(email)) return showAlert('Ingresá un email válido.');
    if (password.length < 8) return showAlert('La contraseña tiene que tener al menos 8 caracteres.');
    if (!$('regTerms').checked) return showAlert('Para crear la cuenta tenés que aceptar los términos.');
    busy(form, true);
    A.request('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: name, email: email, password: password }) })
      .then(function (body) {
        // Registrar la aceptación de términos (no bloquea si falla).
        A.saveSession(body.token, body.user);
        return A.request('/api/myia/accept-terms', { method: 'POST', body: JSON.stringify({}) }).catch(function () {}).then(function () { return body; });
      })
      .then(finish)
      .catch(function (err) { busy(form, false); showAlert(err.status === 400 ? (err.message || 'Ese email ya tiene una cuenta.') : friendly(err)); });
  });
})();
