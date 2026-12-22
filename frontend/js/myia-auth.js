// Módulo de autenticación para páginas Hablaris
// Comparte window.authToken con la landing principal a través de localStorage
// v1.4 - Agregado manejo de Google OAuth y logging detallado

const getApiUrl = () => {
  return window.API_CONFIG?.backendUrl || window.BACKEND_API_URL || 'https://chatwith-api-vxfu.onrender.com';
};

console.log('myia-auth getApiUrl():', getApiUrl());

// Usar window.authToken para evitar conflictos con main.js
if (typeof window.authToken === 'undefined') {
  window.authToken = localStorage.getItem('authToken');
}

let currentUser = null;

function updateAuthUI() {
  console.log('=== myia-auth.js updateAuthUI ===');
  console.log('window.authToken:', window.authToken ? 'EXISTE' : 'NO EXISTE');
  console.log('localStorage.authToken:', localStorage.getItem('authToken') ? 'EXISTE' : 'NO EXISTE');
  console.log('localStorage.userEmail:', localStorage.getItem('userEmail'));
  console.log('localStorage.userId:', localStorage.getItem('userId'));

  const authBtn = document.getElementById('authBtn');
  const authDropdown = document.getElementById('authDropdown');
  const userEmail = localStorage.getItem('userEmail');

  console.log('Elementos encontrados:', {
    authBtn: !!authBtn,
    authDropdown: !!authDropdown
  });

  if (authBtn && authDropdown) {
    if (window.authToken) {
      authBtn.textContent = userEmail || 'Account';
      authDropdown.classList.remove('active');
      console.log('✅ UI actualizada: logged in con email:', userEmail);
    } else {
      authBtn.textContent = 'Account';
      authDropdown.classList.remove('active');
      console.log('❌ UI actualizada: logged out');
    }
  } else {
    console.error('❌ authBtn o authDropdown no encontrados');
  }
}

async function login(email, password) {
  try {
    const response = await fetch(`${getApiUrl()}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (response.ok) {
      window.authToken = data.token;
      localStorage.setItem('authToken', data.token);
      currentUser = data.user;
      updateAuthUI();
      closeModal('authModal');
      showNotification('Login exitoso', 'success');
      
      // Redirigir a la página de procedencia
      const redirectUrl = localStorage.getItem('authRedirectUrl');
      if (redirectUrl) {
        localStorage.removeItem('authRedirectUrl');
        window.location.href = redirectUrl;
      }
      
      return { success: true };
    } else {
      return { success: false, error: data.error };
    }
  } catch (error) {
    return { success: false, error: 'Error de conexión' };
  }
}

async function register(name, email, password) {
  try {
    const response = await fetch(`${getApiUrl()}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json();

    if (response.ok) {
      window.authToken = data.token;
      localStorage.setItem('authToken', data.token);
      currentUser = data.user;
      updateAuthUI();
      closeModal('authModal');
      showNotification('Registro exitoso', 'success');
      
      // Redirigir a la página de procedencia
      const redirectUrl = localStorage.getItem('authRedirectUrl');
      if (redirectUrl) {
        localStorage.removeItem('authRedirectUrl');
        window.location.href = redirectUrl;
      }
      
      return { success: true };
    } else {
      return { success: false, error: data.error };
    }
  } catch (error) {
    return { success: false, error: 'Error de conexión' };
  }
}

function logout() {
  window.authToken = null;
  currentUser = null;
  localStorage.removeItem('authToken');
  localStorage.removeItem('userEmail');
  localStorage.removeItem('userId');
  updateAuthUI();
  showNotification('Sesión cerrada', 'success');
}

async function loginWithGoogle() {
  try {
    const redirectUrl = localStorage.getItem('authRedirectUrl') || window.location.href;
    console.log('Iniciando Google OAuth con redirectUrl:', redirectUrl);
    const response = await fetch(`${getApiUrl()}/api/auth/google?redirectUrl=${encodeURIComponent(redirectUrl)}`);
    const data = await response.json();
    if (data.authUrl) {
      window.location.href = data.authUrl;
    }
  } catch (error) {
    console.error('Error iniciando Google OAuth:', error);
    showNotification('Error al conectar con Google', 'error');
  }
}

async function requestEmailCode(email) {
  try {
    const response = await fetch(`${getApiUrl()}/api/auth/email/request-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });

    const data = await response.json();

    if (response.ok) {
      showNotification('Código enviado a tu email', 'success');
      return { success: true };
    } else {
      return { success: false, error: data.error };
    }
  } catch (error) {
    return { success: false, error: 'Error de conexión' };
  }
}

async function verifyEmailCode(email, code) {
  try {
    const response = await fetch(`${getApiUrl()}/api/auth/email/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    });

    const data = await response.json();

    if (response.ok) {
      window.authToken = data.token;
      localStorage.setItem('authToken', data.token);
      currentUser = data.user;
      updateAuthUI();
      closeModal('authModal');
      showNotification('Login exitoso', 'success');
      
      // Redirigir a la página de procedencia
      const redirectUrl = localStorage.getItem('authRedirectUrl');
      if (redirectUrl) {
        localStorage.removeItem('authRedirectUrl');
        window.location.href = redirectUrl;
      }
      
      return { success: true };
    } else {
      return { success: false, error: data.error };
    }
  } catch (error) {
    return { success: false, error: 'Error de conexión' };
  }
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 1rem 1.5rem;
    background: ${type === 'success' ? '#00ff88' : type === 'error' ? '#ff4444' : '#4a4a4a'};
    color: ${type === 'success' ? '#000' : '#fff'};
    border-radius: 8px;
    z-index: 3000;
    animation: slideIn 0.3s ease;
  `;
  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

function showLoginForm() {
  const modalTitle = document.querySelector('.modal-title');
  const authForm = document.getElementById('authForm');

  if (!modalTitle || !authForm) {
    console.error('Modal o form no encontrado');
    return;
  }

  // Guardar la URL actual para redirección después del login
  localStorage.setItem('authRedirectUrl', window.location.href);

  modalTitle.textContent = 'Inicio de Sesión';
  authForm.innerHTML = `
    <div class="auth-tabs">
      <button class="auth-tab active" data-tab="google">Google OAuth</button>
      <button class="auth-tab" data-tab="email">Email + Código</button>
      <button class="auth-tab" data-tab="register">Registro</button>
    </div>
    
    <div class="auth-tab-content" id="googleTab">
      <button type="button" class="btn btn-primary btn-full" id="googleLoginBtn" style="margin-bottom: var(--spacing-md);">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style="margin-right: 8px;">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
        Continuar con Google
      </button>
      <p style="text-align: center; color: var(--text-secondary); font-size: 0.85rem; margin: var(--spacing-md) 0;">
        Al continuar con Google, aceptas nuestros términos y condiciones.
      </p>
    </div>
    
    <div class="auth-tab-content" id="emailTab" style="display: none;">
      <div class="form-group">
        <label for="emailCode">Email</label>
        <input type="email" id="emailCode" name="emailCode">
        <div class="form-error" id="emailCodeError"></div>
      </div>
      <button type="button" class="btn btn-primary btn-full" id="requestCodeBtn">Enviar Código</button>
      <div class="form-group" id="codeInputGroup" style="display: none; margin-top: 15px;">
        <label for="verificationCode">Código de verificación</label>
        <input type="text" id="verificationCode" name="verificationCode" placeholder="6 dígitos" maxlength="6">
        <div class="form-error" id="verificationCodeError"></div>
      </div>
      <button type="button" class="btn btn-primary btn-full" id="verifyCodeBtn" style="display: none; margin-top: 10px;">Verificar Código</button>
    </div>
    
    <div class="auth-tab-content" id="registerTab" style="display: none;">
      <div class="form-group">
        <label for="registerName">Nombre</label>
        <input type="text" id="registerName" name="registerName" required>
        <div class="form-error" id="registerNameError"></div>
      </div>
      <div class="form-group">
        <label for="registerEmail">Email</label>
        <input type="email" id="registerEmail" name="registerEmail" required>
        <div class="form-error" id="registerEmailError"></div>
      </div>
      <div class="form-group">
        <label for="registerPassword">Contraseña</label>
        <input type="password" id="registerPassword" name="registerPassword" required>
        <div class="form-error" id="registerPasswordError"></div>
      </div>
      <button type="submit" class="btn btn-primary btn-full">Registrarse</button>
    </div>
  `;

  const tabs = document.querySelectorAll('.auth-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const tabName = tab.dataset.tab;
      document.getElementById('googleTab').style.display = tabName === 'google' ? 'block' : 'none';
      document.getElementById('emailTab').style.display = tabName === 'email' ? 'block' : 'none';
      document.getElementById('registerTab').style.display = tabName === 'register' ? 'block' : 'none';
    });
  });

  // Google OAuth
  document.getElementById('googleLoginBtn')?.addEventListener('click', async () => {
    try {
      const redirectUrl = window.location.href;
      const response = await fetch(`${getApiUrl()}/api/auth/google?redirectUrl=${encodeURIComponent(redirectUrl)}`);
      const data = await response.json();
      if (data.authUrl) {
        window.location.href = data.authUrl;
      } else {
        showNotification('Error al obtener URL de autenticación', 'error');
      }
    } catch (error) {
      console.error('Error en Google OAuth:', error);
      showNotification('Error al conectar con Google', 'error');
    }
  });

  // Email + código
  document.getElementById('requestCodeBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('emailCode').value;
    const result = await requestEmailCode(email);
    if (result.success) {
      document.getElementById('codeInputGroup').style.display = 'block';
      document.getElementById('verifyCodeBtn').style.display = 'block';
      document.getElementById('requestCodeBtn').style.display = 'none';
    } else {
      showNotification(result.error, 'error');
    }
  });

  document.getElementById('verifyCodeBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('emailCode').value;
    const code = document.getElementById('verificationCode').value;
    const result = await verifyEmailCode(email, code);
    if (!result.success) {
      showNotification(result.error, 'error');
    }
  });

  // Registro
  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('registerName').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;
    const result = await register(name, email, password);
    if (!result.success) {
      showNotification(result.error, 'error');
    }
  });
}

function initAuth() {
  console.log('=== myia-auth.js initAuth ===');
  console.log('window.authToken:', window.authToken ? 'EXISTE' : 'NO EXISTE');
  console.log('localStorage.authToken:', localStorage.getItem('authToken') ? 'EXISTE' : 'NO EXISTE');

  updateAuthUI();

  const authBtn = document.getElementById('authBtn');
  const authDropdown = document.getElementById('authDropdown');

  authBtn?.addEventListener('click', () => {
    if (window.authToken) {
      authDropdown.classList.toggle('active');
    } else {
      openModal('authModal');
      showLoginForm();
    }
  });

  document.getElementById('logoutBtn')?.addEventListener('click', logout);

  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', (e) => {
      closeModal(e.target.closest('.modal').id);
    });
  });

  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModal(modal.id);
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!authBtn?.contains(e.target) && !authDropdown?.contains(e.target)) {
      authDropdown?.classList.remove('active');
    }
  });

  // Verificar si viene de Google OAuth con token en URL
  const urlParams = new URLSearchParams(window.location.search);
  const oauthToken = urlParams.get('token');
  const oauthError = urlParams.get('error');

  console.log('=== Verificando Google OAuth en URL ===');
  console.log('oauthToken:', oauthToken ? 'EXISTE' : 'NO EXISTE');
  console.log('oauthError:', oauthError);

  if (oauthToken) {
    console.log('=== TOKEN DE GOOGLE OAUTH EN URL ===');
    console.log('Token:', oauthToken);

    window.authToken = oauthToken;
    localStorage.setItem('authToken', oauthToken);

    try {
      const tokenParts = oauthToken.split('.');
      if (tokenParts.length === 3) {
        const payload = JSON.parse(atob(tokenParts[1]));
        console.log('Payload del token:', payload);

        if (payload.userId || payload.id) {
          localStorage.setItem('userId', payload.userId || payload.id);
          console.log('UserId guardado:', payload.userId || payload.id);
        }

        if (payload.email) {
          localStorage.setItem('userEmail', payload.email);
          console.log('Email guardado desde token:', payload.email);
        }
      }
    } catch (e) {
      console.error('Error decodificando token:', e);
    }

    window.history.replaceState({}, document.title, window.location.pathname);
    showNotification('✅ Login con Google exitoso', 'success');

    console.log('Llamando a updateAuthUI() después de Google OAuth');
    updateAuthUI();

    const redirectUrl = localStorage.getItem('authRedirectUrl');
    if (redirectUrl) {
      localStorage.removeItem('authRedirectUrl');
      console.log('Redirigiendo a:', redirectUrl);
      window.location.href = redirectUrl;
    }
  }

  if (oauthError) {
    console.error('Error en Google OAuth:', oauthError);
    showNotification('Error en autenticación con Google', 'error');
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

// Inicializar cuando el DOM esté listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAuth);
} else {
  initAuth();
}
