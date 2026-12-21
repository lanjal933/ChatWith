// Sistema de Consentimiento de Cookies
const COOKIE_CONSENT_KEY = 'crysantem_cookie_consent';
const COOKIE_ACCEPTED = 'accepted';
const COOKIE_REJECTED = 'rejected';

// Elementos del DOM
const cookieBanner = document.getElementById('cookieBanner');
const cookieAcceptBtn = document.getElementById('cookieAcceptBtn');
const cookieRejectBtn = document.getElementById('cookieRejectBtn');
const tapfiliateScript = document.getElementById('tapfiliate-script');

// Verificar si el usuario ya tomó una decisión
function getCookieConsent() {
  return localStorage.getItem(COOKIE_CONSENT_KEY);
}

// Guardar decisión del usuario
function setCookieConsent(decision) {
  localStorage.setItem(COOKIE_CONSENT_KEY, decision);
}

// Mostrar banner de cookies
function showCookieBanner() {
  if (cookieBanner) {
    cookieBanner.style.display = 'block';
  }
}

// Ocultar banner de cookies
function hideCookieBanner() {
  if (cookieBanner) {
    cookieBanner.style.display = 'none';
  }
}

// Cargar Tapfiliate solo si el usuario aceptó cookies
function loadTapfiliate(accepted) {
  if (tapfiliateScript) {
    if (accepted) {
      // Cargar el script de Tapfiliate dinámicamente
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.innerHTML = `
        (function(t,a,p){t.TapfiliateObject=a;t[a]=t[a]||function(){
        (t[a].q=t[a].q||[]).push(arguments)}})(window,'tap');
        tap('create', '65980-934550', { integration: 'crysantem' });
        tap('detect');
      `;
      document.head.appendChild(script);
      console.log('Tapfiliate habilitado (usuario aceptó cookies)');
    } else {
      // Deshabilitar Tapfiliate removiendo el script placeholder
      tapfiliateScript.remove();
      console.log('Tapfiliate deshabilitado (usuario rechazó cookies)');
    }
  }
}

// Aceptar cookies
function acceptCookies() {
  setCookieConsent(COOKIE_ACCEPTED);
  hideCookieBanner();
  loadTapfiliate(true);
  console.log('Usuario aceptó cookies');
}

// Rechazar cookies
function rejectCookies() {
  setCookieConsent(COOKIE_REJECTED);
  hideCookieBanner();
  loadTapfiliate(false);
  console.log('Usuario rechazó cookies');
}

// Inicializar el sistema de cookies
function initCookieConsent() {
  const consent = getCookieConsent();

  if (!consent) {
    // Usuario no ha tomado decisión, mostrar banner
    showCookieBanner();
  } else if (consent === COOKIE_ACCEPTED) {
    // Usuario aceptó, cargar Tapfiliate
    loadTapfiliate(true);
  } else if (consent === COOKIE_REJECTED) {
    // Usuario rechazó, no cargar Tapfiliate
    loadTapfiliate(false);
  }
}

// Event listeners
if (cookieAcceptBtn && cookieRejectBtn) {
  cookieAcceptBtn.addEventListener('click', acceptCookies);
  cookieRejectBtn.addEventListener('click', rejectCookies);
}

// Inicializar cuando el DOM esté listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCookieConsent);
} else {
  initCookieConsent();
}
