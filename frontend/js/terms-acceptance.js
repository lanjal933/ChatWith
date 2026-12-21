// Sistema de Aceptación de Términos y Condiciones
const TERMS_VERSION = '2026-10-12';
const TERMS_ACCEPTANCE_KEY = 'crysantem_terms_accepted';
const USER_ID_KEY = 'crysantem_user_id';

// API URL desde config.js (ya está declarado globalmente)
const API_URL = window.API_URL;

// Elementos del DOM
const termsModal = document.getElementById('termsModal');
const termsCheckbox = document.getElementById('termsCheckbox');
const termsAcceptBtn = document.getElementById('termsAcceptBtn');

// Generar o recuperar user ID
function getUserId() {
  let userId = localStorage.getItem(USER_ID_KEY);
  if (!userId) {
    userId = generateUUID();
    localStorage.setItem(USER_ID_KEY, userId);
  }
  return userId;
}

// Generar UUID simple
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// Verificar si el usuario ya aceptó los términos
async function checkTermsAcceptance() {
  const userId = getUserId();
  
  // Primero verificar en localStorage
  const localAccepted = localStorage.getItem(TERMS_ACCEPTANCE_KEY);
  if (localAccepted === TERMS_VERSION) {
    console.log('Términos ya aceptados (localStorage)');
    return true;
  }

  // Si no está en localStorage, verificar en Supabase
  try {
    const response = await fetch(`${API_URL}/myia/check-terms/${userId}?version=${TERMS_VERSION}`);
    const data = await response.json();
    
    if (data.success && data.accepted) {
      // Guardar en localStorage
      localStorage.setItem(TERMS_ACCEPTANCE_KEY, TERMS_VERSION);
      console.log('Términos ya aceptados (Supabase)');
      return true;
    }
  } catch (error) {
    console.error('Error al verificar aceptación en Supabase:', error);
  }

  return false;
}

// Mostrar modal de términos
function showTermsModal() {
  if (termsModal) {
    termsModal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // Prevenir scroll
  }
}

// Ocultar modal de términos
function hideTermsModal() {
  if (termsModal) {
    termsModal.style.display = 'none';
    document.body.style.overflow = ''; // Restaurar scroll
  }
}

// Aceptar términos
async function acceptTerms() {
  const userId = getUserId();
  
  try {
    const response = await fetch(`${API_URL}/myia/accept-terms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        userId: userId,
        termsVersion: TERMS_VERSION
      })
    });

    const data = await response.json();

    if (data.success) {
      // Guardar en localStorage
      localStorage.setItem(TERMS_ACCEPTANCE_KEY, TERMS_VERSION);
      console.log('Términos aceptados exitosamente');
      
      // Ocultar modal
      hideTermsModal();
    } else {
      console.error('Error al aceptar términos:', data.error);
      alert('Hubo un error al aceptar los términos. Por favor, intenta nuevamente.');
    }
  } catch (error) {
    console.error('Error al aceptar términos:', error);
    alert('Hubo un error de conexión. Por favor, intenta nuevamente.');
  }
}

// Inicializar el sistema de términos
async function initTermsAcceptance() {
  // Verificar si ya aceptó
  const accepted = await checkTermsAcceptance();
  
  if (!accepted) {
    // Mostrar modal
    showTermsModal();
  }
}

// Event listeners
if (termsCheckbox && termsAcceptBtn) {
  // Habilitar/deshabilitar botón según checkbox
  termsCheckbox.addEventListener('change', function() {
    termsAcceptBtn.disabled = !this.checked;
  });

  // Aceptar términos al hacer clic en el botón
  termsAcceptBtn.addEventListener('click', function() {
    if (termsCheckbox.checked) {
      acceptTerms();
    }
  });
}

// Inicializar cuando el DOM esté listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTermsAcceptance);
} else {
  initTermsAcceptance();
}
