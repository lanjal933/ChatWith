// === PRODUCTION CONFIGURATION ===
// URL del backend - detecta automáticamente si es localhost o producción
if (!window.BACKEND_API_URL) {
  // Si estamos en localhost, usar la URL local
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    window.BACKEND_API_URL = window.location.origin;
  } else {
    // En producción, usar la URL de Render
    window.BACKEND_API_URL = 'https://chatwith-api-vxfu.onrender.com';
  }
}

if (!window.API_CONFIG) {
  window.API_CONFIG = {
    backendUrl: window.BACKEND_API_URL,
    endpoints: {
      auth: {
        register: '/api/auth/register',
        login: '/api/auth/login',
        google: '/api/auth/google',
        profile: '/api/auth/profile',
      },
      ai: {
        message: '/api/ai/message',
      },
      config: '/api/config',
    },
  };
}

// === Autenticación automática hacia la API de Hablaris ===
// Toda llamada a /api/myia/* lleva el JWT guardado en localStorage (authToken).
// Si el backend responde 401 en una página privada, se pide iniciar sesión de nuevo.
(function () {
  if (window.__chatwithFetchPatched || typeof window.fetch !== 'function') return;
  window.__chatwithFetchPatched = true;
  var nativeFetch = window.fetch.bind(window);
  var API_HOSTS = [window.BACKEND_API_URL, 'https://chatwith-api-vxfu.onrender.com', 'https://crysantem-backend.onrender.com', 'https://api.crysantem.tech', window.location.origin];

  function isChatWithApi(url) {
    try {
      var u = new URL(url, window.location.href);
      return u.pathname.indexOf('/api/myia/') === 0 && API_HOSTS.some(function (h) { return h && u.origin === new URL(h).origin; });
    } catch (e) { return false; }
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!isChatWithApi(url)) return nativeFetch(input, init);
    init = init || {};
    var headers = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {});
    var token = null;
    try { token = localStorage.getItem('authToken'); } catch (e) { /* storage bloqueado */ }
    if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
    init.headers = headers;
    return nativeFetch(input, init).then(function (res) {
      var isPublicPage = /^\/(responde|asiste|automatiza|intelligence)-|myia-(responde|asiste|automatiza|intelligence|page)\.html/.test(window.location.pathname);
      if (res.status === 401 && !isPublicPage) {
        try {
          localStorage.removeItem('authToken');
          localStorage.setItem('authRedirectUrl', window.location.href);
        } catch (e) { /* noop */ }
        var onLoginPage = /ingresar\.html$|index\.html$|\/$/.test(window.location.pathname);
        if (!onLoginPage && !window.__chatwithAuthRedirect) {
          window.__chatwithAuthRedirect = true;
          var here = window.location.pathname.split('/').pop() + window.location.search;
          window.location.href = 'ingresar.html?next=' + encodeURIComponent(here) + '&expired=1';
        }
      }
      return res;
    });
  };
})();
