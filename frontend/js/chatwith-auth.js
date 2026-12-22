/* Hablaris · Sesión del usuario
   - Guarda el JWT del backend en localStorage.authToken (lo leen config.js y el resto del JS).
   - ChatWithAuth.require(): si no hay sesión válida, manda a ingresar.html y después vuelve.
   Uso en una página privada: <script src="js/chatwith-auth.js" data-require-login></script> */
(function () {
  'use strict';

  function api() {
    return (window.API_CONFIG && window.API_CONFIG.backendUrl) || window.BACKEND_API_URL || 'https://chatwith-api-vxfu.onrender.com';
  }

  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, val) { try { if (val == null) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) { /* storage bloqueado */ } }

  function decode(token) {
    try {
      var part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(part))));
    } catch (e) { return null; }
  }

  function getToken() {
    var t = read('authToken');
    if (!t) return null;
    var p = decode(t);
    // Vencido (o a menos de 1 minuto de vencer): se descarta.
    if (!p || (p.exp && p.exp * 1000 < Date.now() + 60000)) { clearSession(); return null; }
    return t;
  }

  function saveSession(token, user) {
    var p = decode(token) || {};
    write('authToken', token);
    write('userId', (user && user.id) || p.id || p.userId || null);
    write('userEmail', (user && user.email) || p.email || null);
    if (user && user.name) write('userName', user.name);
  }

  function clearSession() {
    ['authToken', 'userId', 'userEmail', 'userName'].forEach(function (k) { write(k, null); });
  }

  function currentPath() {
    return location.pathname.split('/').pop() + location.search;
  }

  // Solo rutas internas: evita redirecciones abiertas con ?next=https://otro-sitio
  // Solo páginas propias: "pagina.html?x=1". Nada de esquemas (javascript:, https:), "//",
  // barras invertidas (el navegador las toma como "/") ni caracteres raros.
  function safeNext(next) {
    var n = String(next || '').trim().replace(/^\/+/, '');
    if (!n || n.length > 300 || /^[a-z][a-z0-9+.-]*:/i.test(n) || /[\\\s\u0000-\u001f]/.test(n) || n.indexOf('//') !== -1) return 'myia-home.html';
    if (!/^[A-Za-z0-9._-]+\.html(?:[?#][A-Za-z0-9._~%=&+:#?-]*)?$/.test(n)) return 'myia-home.html';
    return n;
  }

  function loginUrl(next) {
    return 'ingresar.html?next=' + encodeURIComponent(safeNext(next || currentPath()));
  }

  function require(next) {
    if (getToken()) return true;
    location.replace(loginUrl(next));
    return false;
  }

  function logout(to) {
    clearSession();
    location.href = to || 'index.html';
  }

  function request(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    var t = getToken();
    if (t) headers.Authorization = 'Bearer ' + t;
    return fetch(api() + path, Object.assign({}, opts, { headers: headers })).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var err = new Error(body.error || body.message || 'Error ' + res.status);
          err.status = res.status; err.code = body.code; throw err;
        }
        return body;
      });
    });
  }

  function profile() {
    return request('/api/auth/profile').then(function (b) { return b.user; });
  }

  window.ChatWithAuth = {
    api: api, getToken: getToken, isLoggedIn: function () { return !!getToken(); },
    saveSession: saveSession, clearSession: clearSession, require: require, logout: logout,
    loginUrl: loginUrl, safeNext: safeNext, request: request, profile: profile, decode: decode,
  };

  // Páginas privadas: <script src="js/chatwith-auth.js" data-require-login>
  var me = document.currentScript;
  if (me && me.hasAttribute('data-require-login')) require();
})();
