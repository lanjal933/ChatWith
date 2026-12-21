// Flujo de edición de páginas ChatWith
let currentPageId = null;
let pageConfig = null;
let currentStep = 'builder';
let editData = {
  builder: {},
  prompt: {},
  integrations: {}
};

// API URL - usar la configuración de config.js (ya cargada por main.js)
const getApiUrl = () => window.API_CONFIG?.backendUrl || window.BACKEND_getApiUrl() || window.getApiUrl() || 'https://crysantem-backend.onrender.com';

console.log('myia-edit-flow getApiUrl():', getApiUrl());

// Cargar configuración de la página
async function loadPageConfig() {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    currentPageId = urlParams.get('pageId') || localStorage.getItem('editingAppId');

    if (!currentPageId) {
      showError('No se especificó ninguna página para editar');
      return;
    }

    const token = localStorage.getItem('authToken');
    if (!token) {
      showError('No estás autenticado');
      return;
    }

    // Agregar timestamp para evitar cache
    const timestamp = Date.now();
    const response = await fetch(`${getApiUrl()}/api/myia/config-by-id/${currentPageId}?_t=${timestamp}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });

    const result = await response.json();

    if (result.success && result.data) {
      pageConfig = result.data;
      
      // Verificar que la página esté pagada
      if (pageConfig.payment_status !== 'paid') {
        showError('Esta página no está pagada. Debes completar el pago antes de editar.');
        return;
      }

      console.log('Configuración cargada exitosamente:', pageConfig);
      initializeEditMode();
    } else {
      showError('Error al cargar la configuración: ' + (result.error || 'Desconocido'));
    }
  } catch (error) {
    console.error('Error loading page config:', error);
    showError('Error al cargar la configuración');
  }
}

// Inicializar modo edición
function initializeEditMode() {
  document.getElementById('loadingState').style.display = 'none';
  
  // Cargar configuración en editData
  editData.builder = {
    businessName: pageConfig.business_name,
    slug: pageConfig.slug,
    botName: pageConfig.bot_name,
    headerSubtitle: pageConfig.header_subtitle,
    botAvatar: pageConfig.bot_avatar,
    chatTheme: pageConfig.chat_theme,
    messageBubbleColor: pageConfig.message_bubble_color,
    userBubbleColor: pageConfig.user_bubble_color,
    backgroundType: pageConfig.background_type,
    backgroundColor: pageConfig.background_color,
    gradientStart: pageConfig.gradient_start,
    gradientEnd: pageConfig.gradient_end,
    backgroundImage: pageConfig.background_image
  };

  editData.prompt = {
    welcomeMessage: pageConfig.welcome_message,
    businessNameInput: pageConfig.business_name,
    businessContext: pageConfig.business_context,
    systemPrompt: pageConfig.system_prompt
  };

  editData.integrations = pageConfig.integrations_config || {};

  // Cargar valores en los formularios
  loadBuilderValues();
  showSection('builder');
}

// Cargar valores en el builder
function loadBuilderValues() {
  const fields = {
    businessName: editData.builder.businessName,
    slug: editData.builder.slug,
    botName: editData.builder.botName,
    headerSubtitle: editData.builder.headerSubtitle,
    botAvatar: editData.builder.botAvatar,
    chatTheme: editData.builder.chatTheme,
    messageBubbleColor: editData.builder.messageBubbleColor,
    messageBubbleColorValue: editData.builder.messageBubbleColor,
    userBubbleColor: editData.builder.userBubbleColor,
    userBubbleColorValue: editData.builder.userBubbleColor,
    backgroundType: editData.builder.backgroundType,
    backgroundColor: editData.builder.backgroundColor,
    backgroundColorValue: editData.builder.backgroundColor,
    gradientStart: editData.builder.gradientStart,
    gradientStartValue: editData.builder.gradientStart,
    gradientEnd: editData.builder.gradientEnd,
    gradientEndValue: editData.builder.gradientEnd,
    backgroundImage: editData.builder.backgroundImage
  };

  for (const [field, value] of Object.entries(fields)) {
    const element = document.getElementById(field);
    if (element && value) {
      element.value = value;
    }
  }

  // Manejar background type
  handleBackgroundTypeChange();
}

// Cargar valores en el prompt
function loadPromptValues() {
  const fields = {
    welcomeMessage: editData.prompt.welcomeMessage,
    businessNameInput: editData.prompt.businessNameInput,
    businessContext: editData.prompt.businessContext,
    systemPrompt: editData.prompt.systemPrompt
  };

  for (const [field, value] of Object.entries(fields)) {
    const element = document.getElementById(field);
    if (element && value) {
      element.value = value;
    }
  }
}

// Cargar valores en integraciones
function loadIntegrationsValues() {
  const integrations = editData.integrations;
  
  console.log('Cargando valores de integraciones:', integrations);
  
  if (integrations.google_sheets) {
    const databaseSheetId = document.getElementById('databaseSheetId');
    const sheetsPrompt = document.getElementById('sheetsPrompt');
    if (databaseSheetId) databaseSheetId.value = integrations.google_sheets.sheet_id || '';
    if (sheetsPrompt) sheetsPrompt.value = integrations.google_sheets.instructions || '';
  }

  if (integrations.google_drive) {
    const driveFolderId = document.getElementById('driveFolderId');
    const drivePrompt = document.getElementById('drivePrompt');
    if (driveFolderId) driveFolderId.value = integrations.google_drive.folder_id || '';
    if (drivePrompt) drivePrompt.value = integrations.google_drive.instructions || '';
  }

  if (integrations.google_calendar) {
    const calendarId = document.getElementById('calendarId');
    const calendarPrompt = document.getElementById('calendarPrompt');
    if (calendarId) calendarId.value = integrations.google_calendar.calendar_id || '';
    if (calendarPrompt) calendarPrompt.value = integrations.google_calendar.instructions || '';
  }

  if (integrations.gmail) {
    const gmailEmail = document.getElementById('gmailEmail');
    if (gmailEmail) gmailEmail.value = integrations.gmail.email || '';
  }
}

// Manejar cambio de tipo de fondo
function handleBackgroundTypeChange() {
  const backgroundType = document.getElementById('backgroundType')?.value;
  const solidGroup = document.getElementById('solidColorGroup');
  const gradientGroup = document.getElementById('gradientGroup');
  const imageGroup = document.getElementById('imageGroup');

  if (solidGroup) solidGroup.style.display = backgroundType === 'solid' ? 'block' : 'none';
  if (gradientGroup) gradientGroup.style.display = backgroundType === 'gradient' ? 'block' : 'none';
  if (imageGroup) imageGroup.style.display = backgroundType === 'image' ? 'block' : 'none';
}

// Guardar datos del builder
function saveBuilderData() {
  editData.builder = {
    businessName: document.getElementById('businessName')?.value || '',
    slug: document.getElementById('slug')?.value || '',
    botName: document.getElementById('botName')?.value || '',
    headerSubtitle: document.getElementById('headerSubtitle')?.value || '',
    botAvatar: document.getElementById('botAvatar')?.value || '',
    chatTheme: document.getElementById('chatTheme')?.value || 'dark',
    messageBubbleColor: document.getElementById('messageBubbleColor')?.value || '#00ff88',
    userBubbleColor: document.getElementById('userBubbleColor')?.value || '#333333',
    backgroundType: document.getElementById('backgroundType')?.value || 'solid',
    backgroundColor: document.getElementById('backgroundColor')?.value || '#0d0d0d',
    gradientStart: document.getElementById('gradientStart')?.value || '#0d0d0d',
    gradientEnd: document.getElementById('gradientEnd')?.value || '#1a1a1a',
    backgroundImage: document.getElementById('backgroundImage')?.value || ''
  };
}

// Guardar datos del prompt
function savePromptData() {
  editData.prompt = {
    welcomeMessage: document.getElementById('welcomeMessage')?.value || '',
    businessNameInput: document.getElementById('businessNameInput')?.value || '',
    businessContext: document.getElementById('businessContext')?.value || '',
    systemPrompt: document.getElementById('systemPrompt')?.value || ''
  };
}

// Guardar datos de integraciones
function saveIntegrationsData() {
  // Preservar datos existentes que no se editan
  const existingIntegrations = pageConfig.integrations_config || {};
  
  editData.integrations = {
    google_sheets: {
      sheet_id: document.getElementById('databaseSheetId')?.value || existingIntegrations.google_sheets?.sheet_id || '',
      instructions: document.getElementById('sheetsPrompt')?.value || existingIntegrations.google_sheets?.instructions || '',
      // Preservar campos adicionales
      ...(existingIntegrations.google_sheets || {})
    },
    google_drive: {
      folder_id: document.getElementById('driveFolderId')?.value || existingIntegrations.google_drive?.folder_id || '',
      instructions: document.getElementById('drivePrompt')?.value || existingIntegrations.google_drive?.instructions || '',
      ...(existingIntegrations.google_drive || {})
    },
    google_calendar: {
      calendar_id: document.getElementById('calendarId')?.value || existingIntegrations.google_calendar?.calendar_id || '',
      instructions: document.getElementById('calendarPrompt')?.value || existingIntegrations.google_calendar?.instructions || '',
      ...(existingIntegrations.google_calendar || {})
    },
    gmail: {
      email: document.getElementById('gmailEmail')?.value || existingIntegrations.gmail?.email || '',
      ...(existingIntegrations.gmail || {})
    }
  };
  
  // Limpiar campos duplicados si los hubo
  if (editData.integrations.google_sheets.sheet_id) {
    delete editData.integrations.google_sheets.sheet_id;
    editData.integrations.google_sheets.sheet_id = document.getElementById('databaseSheetId')?.value || '';
  }
}

// Renderizar sección de prompt
function renderPromptSection() {
  saveBuilderData();
  loadPromptValues();
  showSection('prompt');
}

// Renderizar sección de integraciones
function renderIntegrationsSection() {
  savePromptData();
  loadIntegrationsValues();
  showSection('integrations');
}

// Mostrar sección
function showSection(step) {
  currentStep = step;
  
  // Ocultar todas las secciones
  document.querySelectorAll('.edit-section').forEach(section => {
    section.classList.remove('active');
  });
  
  // Mostrar sección actual
  document.getElementById(`${step}Section`).classList.add('active');
  
  // Actualizar indicador de progreso
  document.querySelectorAll('.progress-step').forEach(stepEl => {
    stepEl.classList.remove('active', 'completed');
    if (stepEl.dataset.step === step) {
      stepEl.classList.add('active');
    }
  });
}

// Guardar todos los cambios en Supabase
async function saveAllChanges() {
  try {
    saveIntegrationsData();
    
    const token = localStorage.getItem('authToken');
    if (!token) {
      alert('No estás autenticado');
      return;
    }

    const updateData = {
      // Builder data
      business_name: editData.builder.businessName,
      slug: editData.builder.slug,
      bot_name: editData.builder.botName,
      header_subtitle: editData.builder.headerSubtitle,
      bot_avatar: editData.builder.botAvatar,
      chat_theme: editData.builder.chatTheme,
      message_bubble_color: editData.builder.messageBubbleColor,
      user_bubble_color: editData.builder.userBubbleColor,
      background_type: editData.builder.backgroundType,
      background_color: editData.builder.backgroundColor,
      gradient_start: editData.builder.gradientStart,
      gradient_end: editData.builder.gradientEnd,
      background_image: editData.builder.backgroundImage,
      
      // Prompt data
      welcome_message: editData.prompt.welcomeMessage,
      business_context: editData.prompt.businessContext,
      system_prompt: editData.prompt.systemPrompt,
      
      // Integrations data
      integrations_config: editData.integrations
    };

    console.log('Guardando cambios:', updateData);

    // Agregar timestamp para evitar cache
    const timestamp = Date.now();
    const response = await fetch(`${getApiUrl()}/api/myia/edit-page/${currentPageId}?_t=${timestamp}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      },
      body: JSON.stringify(updateData)
    });

    const result = await response.json();
    console.log('Respuesta del servidor:', result);

    if (result.success) {
      alert('Cambios guardados exitosamente');
      // Limpiar localStorage para forzar recarga
      localStorage.removeItem('editingAppId');
      window.location.href = 'myia-dashboard.html';
    } else {
      alert('Error al guardar cambios: ' + (result.error || 'Desconocido'));
    }
  } catch (error) {
    console.error('Error saving changes:', error);
    alert('Error al guardar cambios');
  }
}

// Mostrar error
function showError(message) {
  document.getElementById('loadingState').style.display = 'none';
  document.getElementById('errorState').style.display = 'block';
  document.getElementById('errorMessage').textContent = message;
}

// Inicializar
document.addEventListener('DOMContentLoaded', () => {
  loadPageConfig();

  // Botón volver
  document.getElementById('backBtn').addEventListener('click', () => {
    window.location.href = 'myia-dashboard.html';
  });

  // Manejar cambio de tipo de fondo
  document.getElementById('backgroundType')?.addEventListener('change', handleBackgroundTypeChange);

  // Navegación entre secciones
  document.getElementById('builderNextBtn').addEventListener('click', () => {
    renderPromptSection();
  });

  document.getElementById('promptBackBtn').addEventListener('click', () => {
    loadBuilderValues();
    showSection('builder');
  });

  document.getElementById('promptNextBtn').addEventListener('click', () => {
    renderIntegrationsSection();
  });

  document.getElementById('integrationsBackBtn').addEventListener('click', () => {
    loadPromptValues();
    showSection('prompt');
  });

  // Guardar cambios
  document.getElementById('saveBtn').addEventListener('click', saveAllChanges);
});
