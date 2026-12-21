// Sistema de verificación de autenticación obligatoria
// Este script verifica si el usuario está autenticado antes de permitir el acceso
// v1.5 - Agregados console.logs para depuración

// Usar API_URL global si está definido, sino usar API_CONFIG
const API_URL = window.API_URL || window.API_CONFIG?.backendUrl || 'https://chatwith-api-vxfu.onrender.com';

// Modo: 'strict' (verifica al cargar) o 'demo' (verifica solo al interactuar)
const AUTH_MODE = window.AUTH_MODE || 'demo';

function checkAuthAndShowOverlay() {
  const authToken = localStorage.getItem('authToken');
  
  if (!authToken) {
    showAuthOverlay();
    return false;
  }
  
  // Verificar si el token es válido haciendo una petición al perfil
  verifyToken(authToken).then(isValid => {
    if (!isValid) {
      localStorage.removeItem('authToken');
      localStorage.removeItem('userEmail');
      showAuthOverlay();
    }
  });
  
  return true;
}

// Función para verificar auth antes de una acción (modo demo)
function checkAuthBeforeAction(callback) {
  const authToken = localStorage.getItem('authToken');
  
  if (!authToken) {
    showAuthOverlay();
    return false;
  }
  
  verifyToken(authToken).then(isValid => {
    if (!isValid) {
      localStorage.removeItem('authToken');
      localStorage.removeItem('userEmail');
      showAuthOverlay();
    } else {
      if (callback) callback();
    }
  });
  
  return true;
}

async function verifyToken(token) {
  try {
    const response = await fetch(`${API_URL}/api/auth/profile`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    return response.ok;
  } catch (error) {
    console.error('Error verificando token:', error);
    // Si hay error de red, asumimos que el token es válido para no bloquear al usuario
    return true;
  }
}

function showAuthOverlay() {
  // Crear overlay si no existe
  if (document.getElementById('authOverlay')) {
    document.getElementById('authOverlay').style.display = 'flex';
    return;
  }

  const overlay = document.createElement('div');
  overlay.id = 'authOverlay';
  overlay.innerHTML = `
    <div class="auth-overlay-content">
      <div class="auth-overlay-icon">🔒</div>
      <h2 class="auth-overlay-title">Autenticación Requerida</h2>
      <p class="auth-overlay-message">
        Para acceder a esta funcionalidad, necesitas estar registrado y verificado.
        Es gratis y solo toma unos segundos.
      </p>
      <div class="auth-overlay-buttons">
        <button class="auth-overlay-btn auth-overlay-btn-primary" id="authOverlayRegister">
          Registrarse Gratis
        </button>
        <button class="auth-overlay-btn auth-overlay-btn-secondary" id="authOverlayLogin">
          Iniciar Sesión
        </button>
      </div>
      <p class="auth-overlay-note">
        Al registrarte, aceptas nuestros términos y condiciones.
      </p>
    </div>
  `;

  // Agregar estilos
  const style = document.createElement('style');
  style.textContent = `
    #authOverlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.95);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      backdrop-filter: blur(10px);
    }

    .auth-overlay-content {
      background: linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%);
      border: 1px solid #333;
      border-radius: 20px;
      padding: 40px;
      max-width: 500px;
      width: 90%;
      text-align: center;
      box-shadow: 0 20px 60px rgba(0, 255, 136, 0.1);
    }

    .auth-overlay-icon {
      font-size: 4rem;
      margin-bottom: 20px;
    }

    .auth-overlay-title {
      font-size: 1.8rem;
      font-weight: 700;
      color: #fff;
      margin-bottom: 16px;
      font-family: 'Sora', sans-serif;
    }

    .auth-overlay-message {
      font-size: 1rem;
      color: #aaa;
      line-height: 1.6;
      margin-bottom: 32px;
    }

    .auth-overlay-buttons {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 20px;
    }

    .auth-overlay-btn {
      padding: 16px 32px;
      border-radius: 12px;
      font-size: 1rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.3s ease;
      border: none;
      font-family: 'Inter', sans-serif;
    }

    .auth-overlay-btn-primary {
      background: #00ff88;
      color: #000;
    }

    .auth-overlay-btn-primary:hover {
      background: #00cc6a;
      transform: translateY(-2px);
      box-shadow: 0 8px 20px rgba(0, 255, 136, 0.3);
    }

    .auth-overlay-btn-secondary {
      background: transparent;
      color: #00ff88;
      border: 2px solid #00ff88;
    }

    .auth-overlay-btn-secondary:hover {
      background: rgba(0, 255, 136, 0.1);
      transform: translateY(-2px);
    }

    .auth-overlay-note {
      font-size: 0.85rem;
      color: #666;
    }

    @media (max-width: 768px) {
      .auth-overlay-content {
        padding: 30px 20px;
      }

      .auth-overlay-title {
        font-size: 1.5rem;
      }

      .auth-overlay-message {
        font-size: 0.9rem;
      }
    }
  `;

  document.head.appendChild(style);
  document.body.appendChild(overlay);

  // Event listeners - verificar dinámicamente al hacer click
  document.getElementById('authOverlayRegister').addEventListener('click', () => {
    console.log('=== Botón Registrarse clickeado ===');
    console.log('window.showLoginForm:', typeof window.showLoginForm);
    console.log('window.openModal:', typeof window.openModal);
    
    localStorage.setItem('authRedirectUrl', window.location.href);
    // Verificar si showLoginForm y openModal existen en el momento del click
    if (window.showLoginForm && typeof window.showLoginForm === 'function' && 
        window.openModal && typeof window.openModal === 'function') {
      console.log('Abriendo modal local');
      window.openModal('authModal');
      window.showLoginForm();
      document.getElementById('authOverlay').style.display = 'none';
    } else {
      console.log('Redirigiendo a index.html (funciones no disponibles)');
      // Si no existe el modal local, redirigir a index.html
      window.location.href = 'myia-home.html';
    }
  });

  document.getElementById('authOverlayLogin').addEventListener('click', () => {
    console.log('=== Botón Iniciar Sesión clickeado ===');
    console.log('window.showLoginForm:', typeof window.showLoginForm);
    console.log('window.openModal:', typeof window.openModal);
    
    localStorage.setItem('authRedirectUrl', window.location.href);
    // Verificar si showLoginForm y openModal existen en el momento del click
    if (window.showLoginForm && typeof window.showLoginForm === 'function' &&
        window.openModal && typeof window.openModal === 'function') {
      console.log('Abriendo modal local');
      window.openModal('authModal');
      window.showLoginForm();
      document.getElementById('authOverlay').style.display = 'none';
    } else {
      console.log('Redirigiendo a index.html (funciones no disponibles)');
      // Si no existe el modal local, redirigir a index.html
      window.location.href = 'myia-home.html';
    }
  });
}

// Verificar auth al cargar la página (solo en modo stricto)
document.addEventListener('DOMContentLoaded', () => {
  if (AUTH_MODE === 'strict') {
    checkAuthAndShowOverlay();
  }
});
