// Script simplificado solo para autenticación modal
// Para usar en páginas ChatWith que no tienen el navbar completo
// v1.14 - Timestamp cache bust: 202501151930

const getApiUrl = () => {
  return window.API_CONFIG?.backendUrl || window.BACKEND_API_URL || 'https://crysantem-backend.onrender.com';
};

console.log('=== DEBUG: auth-modal-v2.js cargado, API_URL:', getApiUrl());
console.log('URL actual:', window.location.href);
console.log('URL params:', window.location.search);

// Usar window.authToken para evitar conflicto con otros scripts
if (typeof window.authToken === 'undefined') {
  window.authToken = localStorage.getItem('authToken');
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  } else {
    console.error(`Modal con id "${modalId}" no encontrado`);
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }
}

// Hacer funciones disponibles globalmente
window.openModal = openModal;
window.closeModal = closeModal;
window.showLoginForm = showLoginForm;

function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 1rem 1.5rem;
    background: ${type === 'success' ? '#00ff88' : type === 'error' ? '#ff6b6b' : '#333'};
    color: ${type === 'success' ? '#000' : '#fff'};
    border-radius: 8px;
    z-index: 10001;
    animation: slideIn 0.3s ease;
  `;
  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

const authModalStyle = document.createElement('style');
authModalStyle.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
  @keyframes slideOut {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(100%); opacity: 0; }
  }
`;
document.head.appendChild(authModalStyle);

function showLoginForm() {
  localStorage.setItem('authRedirectUrl', window.location.href);

  const modalTitle = document.querySelector('.modal-title');
  const authForm = document.getElementById('authForm');

  if (!modalTitle || !authForm) {
    console.error('Modal o form no encontrado');
    return;
  }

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
        <input type="text" id="registerName" name="registerName">
        <div class="form-error" id="registerNameError"></div>
      </div>
      <div class="form-group">
        <label for="registerEmail">Email</label>
        <input type="email" id="registerEmail" name="registerEmail">
        <div class="form-error" id="registerEmailError"></div>
      </div>
      <div class="form-group">
        <label for="registerPassword">Contraseña</label>
        <input type="password" id="registerPassword" name="registerPassword">
        <div class="form-error" id="registerPasswordError"></div>
      </div>
      <button type="button" class="btn btn-primary btn-full" id="registerBtn">Registrarse</button>
    </div>
  `;
}

async function loginWithGoogle() {
  try {
    const redirectUrl = localStorage.getItem('authRedirectUrl') || window.location.href;
    console.log('Iniciando Google OAuth con redirectUrl:', redirectUrl);
    const response = await fetch(`${getApiUrl()}/api/auth/google?redirectUrl=${encodeURIComponent(redirectUrl)}`);
    const data = await response.json();
    console.log('Respuesta de Google OAuth:', data);
    if (data.authUrl) {
      console.log('Redirigiendo a Google authUrl:', data.authUrl);
      window.location.href = data.authUrl;
    } else {
      console.error('No se recibió authUrl:', data);
      showNotification('Error al obtener URL de autenticación', 'error');
    }
  } catch (error) {
    console.error('Error iniciando Google OAuth:', error);
    showNotification('Error al iniciar Google OAuth', 'error');
  }
}

async function requestCode() {
  const emailInput = document.getElementById('emailCode');
  if (!emailInput) {
    console.error('Input de email no encontrado');
    return;
  }

  const email = emailInput.value;
  if (!email) {
    document.getElementById('emailCodeError').textContent = 'Email requerido';
    return;
  }

  console.log('Solicitando código para email:', email);

  try {
    const response = await fetch(`${getApiUrl()}/api/auth/email/request-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await response.json();

    console.log('Respuesta del servidor:', data);

    // El backend devuelve {message: 'Código enviado exitosamente', expiresIn: 600}
    // Aceptamos success o message como indicador de éxito
    if (data.success || data.message) {
      const codeInputGroup = document.getElementById('codeInputGroup');
      const verifyCodeBtn = document.getElementById('verifyCodeBtn');
      const requestCodeBtn = document.getElementById('requestCodeBtn');

      console.log('Elementos encontrados:', {
        codeInputGroup: !!codeInputGroup,
        verifyCodeBtn: !!verifyCodeBtn,
        requestCodeBtn: !!requestCodeBtn
      });

      if (codeInputGroup) {
        codeInputGroup.style.display = 'block';
        console.log('Mostrando codeInputGroup');
      }
      if (verifyCodeBtn) {
        verifyCodeBtn.style.display = 'block';
        console.log('Mostrando verifyCodeBtn');
      }
      if (requestCodeBtn) {
        requestCodeBtn.style.display = 'none';
        console.log('Ocultando requestCodeBtn');
      }

      showNotification('✅ Código enviado exitosamente a tu email. Revisa tu bandeja de entrada.', 'success');
      console.log('Código enviado, mostrando campo de verificación');
    } else {
      document.getElementById('emailCodeError').textContent = data.error || 'Error al enviar código';
      console.error('Error del servidor:', data.error);
    }
  } catch (error) {
    console.error('Error solicitando código:', error);
    document.getElementById('emailCodeError').textContent = 'Error de conexión';
  }
}

async function verifyCode() {
  const emailInput = document.getElementById('emailCode');
  const codeInput = document.getElementById('verificationCode');

  if (!emailInput || !codeInput) {
    console.error('Inputs no encontrados');
    return;
  }

  const email = emailInput.value;
  const code = codeInput.value;

  console.log('Verificando código para email:', email);
  console.log('Código:', code);

  if (!email || !code) {
    document.getElementById('verificationCodeError').textContent = 'Email y código requeridos';
    return;
  }

  try {
    const response = await fetch(`${getApiUrl()}/api/auth/email/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code })
    });
    const data = await response.json();

    console.log('Respuesta de verificación:', data);
    console.log('Status:', response.status);

    // Aceptamos success o message como indicador de éxito
    if (data.success || data.message) {
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('userEmail', email);
      localStorage.setItem('userId', data.userId);
      window.authToken = data.token;

      console.log('=== LOGIN EXITOSO ===');
      console.log('Token guardado:', data.token);
      console.log('Email guardado:', email);
      console.log('UserId guardado:', data.userId);

      updateAuthUI();
      closeModal('authModal');
      showNotification('✅ Login exitoso. Bienvenido!', 'success');

      const redirectUrl = localStorage.getItem('authRedirectUrl');
      if (redirectUrl) {
        localStorage.removeItem('authRedirectUrl');
        console.log('Redirigiendo a:', redirectUrl);
        window.location.href = redirectUrl;
      }
    } else {
      document.getElementById('verificationCodeError').textContent = data.error || 'Código inválido';
      console.error('Error del servidor:', data.error);
    }
  } catch (error) {
    console.error('Error verificando código:', error);
    document.getElementById('verificationCodeError').textContent = 'Error de conexión';
  }
}

async function register() {
  const name = document.getElementById('registerName').value;
  const email = document.getElementById('registerEmail').value;
  const password = document.getElementById('registerPassword').value;

  if (!name || !email || !password) {
    showNotification('Nombre, email y contraseña requeridos', 'error');
    return;
  }

  console.log('Registrando usuario:', name, email);

  try {
    const response = await fetch(`${getApiUrl()}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    const data = await response.json();

    console.log('Respuesta de registro:', data);

    // Aceptamos success o message como indicador de éxito
    if (data.success || data.message) {
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('userEmail', email);
      localStorage.setItem('userId', data.userId);
      window.authToken = data.token;

      console.log('=== REGISTRO EXITOSO ===');
      console.log('Token guardado:', data.token);
      console.log('Email guardado:', email);
      console.log('UserId guardado:', data.userId);

      updateAuthUI();
      closeModal('authModal');
      showNotification('✅ Registro exitoso. Bienvenido!', 'success');

      const redirectUrl = localStorage.getItem('authRedirectUrl');
      if (redirectUrl) {
        localStorage.removeItem('authRedirectUrl');
        console.log('Redirigiendo a:', redirectUrl);
        window.location.href = redirectUrl;
      }
    } else {
      showNotification(data.error || 'Error en registro', 'error');
      console.error('Error del servidor:', data.error);
    }
  } catch (error) {
    console.error('Error en registro:', error);
    showNotification('Error de conexión', 'error');
  }
}

function updateAuthUI() {
  console.log('=== updateAuthUI llamado ===');
  console.log('window.authToken:', window.authToken ? 'EXISTE' : 'NO EXISTE');
  console.log('localStorage.authToken:', localStorage.getItem('authToken') ? 'EXISTE' : 'NO EXISTE');
  console.log('localStorage.userEmail:', localStorage.getItem('userEmail'));
  console.log('localStorage.userId:', localStorage.getItem('userId'));

  const authBtn = document.getElementById('authBtn');
  const authDropdown = document.getElementById('authDropdown');
  const userEmailDisplay = document.getElementById('userEmailDisplay');
  const userEmail = localStorage.getItem('userEmail');

  console.log('Elementos encontrados:', {
    authBtn: !!authBtn,
    authDropdown: !!authDropdown,
    userEmailDisplay: !!userEmailDisplay
  });

  if (authBtn && authDropdown) {
    if (window.authToken) {
      authBtn.textContent = userEmail || 'Account';
      authDropdown.classList.remove('active');
      if (userEmailDisplay) {
        userEmailDisplay.textContent = userEmail || '';
      }
      console.log('✅ UI actualizada: logged in con email:', userEmail);
    } else {
      authBtn.textContent = 'Account';
      authDropdown.classList.remove('active');
      if (userEmailDisplay) {
        userEmailDisplay.textContent = '';
      }
      console.log('❌ UI actualizada: logged out');
    }
  } else {
    console.error('❌ authBtn o authDropdown no encontrados');
  }
}

// Inicializar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => {
  console.log('DOM Loaded - auth-modal.js v1.10');

  // Actualizar UI de autenticación
  updateAuthUI();

  // Event listener para botón Account
  const authBtn = document.getElementById('authBtn');
  const authDropdown = document.getElementById('authDropdown');

  if (authBtn) {
    authBtn.addEventListener('click', () => {
      if (window.authToken) {
        if (authDropdown) {
          authDropdown.classList.toggle('active');
        }
      } else {
        localStorage.setItem('authRedirectUrl', window.location.href);
        openModal('authModal');
        showLoginForm();
      }
    });
  }

  // Event listener para logout
  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userId');
    window.authToken = null;
    updateAuthUI();
    showNotification('Sesión cerrada', 'success');
    if (authDropdown) {
      authDropdown.classList.remove('active');
    }
  });

  // Cerrar dropdown al hacer click fuera
  document.addEventListener('click', (e) => {
    if (!authBtn?.contains(e.target) && !authDropdown?.contains(e.target)) {
      authDropdown?.classList.remove('active');
    }
  });

  // Verificar si viene de Google OAuth con token en URL
  const urlParams = new URLSearchParams(window.location.search);
  const oauthToken = urlParams.get('token');
  const oauthError = urlParams.get('error');

  console.log('=== VERIFICANDO TOKEN EN URL ===');
  console.log('oauthToken:', oauthToken ? 'EXISTE' : 'NO EXISTE');
  console.log('oauthError:', oauthError);
  console.log('URL completa:', window.location.href);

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

  // Event listeners para cerrar modal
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

  // Event listeners usando event delegation para botones generados dinámicamente
  document.addEventListener('click', (e) => {
    // Tabs
    if (e.target.classList.contains('auth-tab')) {
      e.preventDefault();
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');

      const tabName = e.target.dataset.tab;
      document.querySelectorAll('.auth-tab-content').forEach(content => {
        content.style.display = 'none';
      });
      document.getElementById(`${tabName}Tab`).style.display = 'block';
    }

    // Google login
    if (e.target.id === 'googleLoginBtn') {
      e.preventDefault();
      loginWithGoogle();
    }

    // Request code
    if (e.target.id === 'requestCodeBtn') {
      e.preventDefault();
      requestCode();
    }

    // Verify code
    if (e.target.id === 'verifyCodeBtn') {
      e.preventDefault();
      verifyCode();
    }

    // Register
    if (e.target.id === 'registerBtn') {
      e.preventDefault();
      register();
    }
  });
});
