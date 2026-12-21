// Configuración del prompt
let promptConfig = {
  welcomeMessage: '',
  businessContext: '',
  systemPrompt: ''
};

// Cargar configuración desde localStorage
function loadConfig() {
  const savedConfig = localStorage.getItem('promptConfig');
  if (savedConfig) {
    promptConfig = JSON.parse(savedConfig);
    document.getElementById('welcomeMessage').value = promptConfig.welcomeMessage || '';
    document.getElementById('businessContext').value = promptConfig.businessContext || '';
    document.getElementById('systemPrompt').value = promptConfig.systemPrompt || '';
    updateCharacterCounts();
  } else {
    // Intentar cargar desde builderConfig si existe
    const builderConfig = localStorage.getItem('builderConfig');
    if (builderConfig) {
      const config = JSON.parse(builderConfig);
      promptConfig.welcomeMessage = config.welcomeMessage || 'Hola, ¿en qué puedo ayudarte?';
      promptConfig.businessContext = config.businessContext || '';
      promptConfig.systemPrompt = config.systemPrompt || '';

      document.getElementById('welcomeMessage').value = promptConfig.welcomeMessage;
      document.getElementById('businessContext').value = promptConfig.businessContext;
      document.getElementById('systemPrompt').value = promptConfig.systemPrompt;
      updateCharacterCounts();
    }
  }
}

// Guardar configuración en localStorage
function saveConfig() {
  promptConfig.welcomeMessage = document.getElementById('welcomeMessage').value;
  promptConfig.businessContext = document.getElementById('businessContext').value;
  promptConfig.systemPrompt = document.getElementById('systemPrompt').value;
  promptConfig.businessName = document.getElementById('businessNameInput').value;

  localStorage.setItem('promptConfig', JSON.stringify(promptConfig));

  // También actualizar builderConfig para mantener consistencia
  const builderConfig = localStorage.getItem('builderConfig');
  if (builderConfig) {
    const config = JSON.parse(builderConfig);
    config.welcomeMessage = promptConfig.welcomeMessage;
    config.businessContext = promptConfig.businessContext;
    config.systemPrompt = promptConfig.systemPrompt;
    // Si acá el nombre está vacío, se conserva el que se cargó en Diseño.
    if (promptConfig.businessName && promptConfig.businessName.trim()) config.businessName = promptConfig.businessName;
    localStorage.setItem('builderConfig', JSON.stringify(config));
  }
}

// Actualizar contadores de caracteres
function updateCharacterCounts() {
  const welcome = document.getElementById('welcomeMessage');
  const context = document.getElementById('businessContext');
  const prompt = document.getElementById('systemPrompt');
  const welcomeCount = document.getElementById('welcomeCount');
  const contextCount = document.getElementById('contextCount');
  const promptCount = document.getElementById('promptCount');

  // Welcome message (max 200)
  const welcomeLength = welcome.value.length;
  welcomeCount.textContent = `${welcomeLength}/200 caracteres`;
  welcomeCount.className = 'character-count';
  if (welcomeLength > 180) {
    welcomeCount.classList.add('warning');
  }
  if (welcomeLength >= 200) {
    welcomeCount.classList.add('error');
  }

  // Business context (max 2000)
  const contextLength = context.value.length;
  contextCount.textContent = `${contextLength}/2000 caracteres`;
  contextCount.className = 'character-count';
  if (contextLength > 1800) {
    contextCount.classList.add('warning');
  }
  if (contextLength >= 2000) {
    contextCount.classList.add('error');
  }

  // System prompt (max 4000)
  const promptLength = prompt.value.length;
  promptCount.textContent = `${promptLength}/4000 caracteres`;
  promptCount.className = 'character-count';
  if (promptLength > 3500) {
    promptCount.classList.add('warning');
  }
  if (promptLength >= 4000) {
    promptCount.classList.add('error');
  }
}

// Reemplazar placeholder [NOMBRE DEL NEGOCIO] con el nombre real
function replaceBusinessName() {
  const businessName = document.getElementById('businessNameInput').value;
  const systemPrompt = document.getElementById('systemPrompt');
  
  if (businessName) {
    systemPrompt.value = systemPrompt.value.replace(/\[NOMBRE DEL NEGOCIO\]/g, businessName);
    saveConfig();
  }
}

// Cargar ejemplo de prompt
function loadExample(exampleType) {
  const businessName = document.getElementById('businessNameInput').value || '[NOMBRE DEL NEGOCIO]';
  const businessContext = document.getElementById('businessContext');

  const examples = {
    basic: `Somos una tienda de ropa online. El agente debe ser amigable y entusiasta, ayudando a los clientes a encontrar prendas según su estilo y presupuesto. Escucha sus preferencias y haz recomendaciones personalizadas.`,
    sales: `Somos una empresa de software B2B. El agente debe ser profesional y consultivo, entendiendo las necesidades del cliente antes de ofrecer soluciones. Usa un tono de confianza y expertise.`,
    support: `Somos un servicio de soporte técnico. El agente debe ser paciente y claro, explicando conceptos técnicos de forma sencilla. Si no puede resolver, debe derivar a un especialista humano con los detalles del problema.`
  };

  if (examples[exampleType]) {
    businessContext.value = examples[exampleType];
    updateCharacterCounts();
    saveConfig();
  }
}

// Validar configuración antes de continuar
function validateConfig() {
  const welcome = document.getElementById('welcomeMessage').value.trim();
  const context = document.getElementById('businessContext').value.trim();
  const prompt = document.getElementById('systemPrompt').value.trim();

  if (!welcome) {
    alert('Por favor ingresa un mensaje de bienvenida');
    return false;
  }

  if (!context) {
    alert('Por favor ingresa el contexto y personalidad del negocio');
    return false;
  }

  if (welcome.length > 200) {
    alert('El mensaje de bienvenida no puede exceder 200 caracteres');
    return false;
  }

  if (context.length > 2000) {
    alert('El contexto del negocio no puede exceder 2000 caracteres');
    return false;
  }

  if (prompt.length > 4000) {
    alert('El system prompt no puede exceder 4000 caracteres');
    return false;
  }

  return true;
}

// Inicializar event listeners
function initEventListeners() {
  const welcomeInput = document.getElementById('welcomeMessage');
  const contextInput = document.getElementById('businessContext');
  const promptInput = document.getElementById('systemPrompt');
  const businessInput = document.getElementById('businessNameInput');
  const backBtn = document.getElementById('backBtn');
  const continueBtn = document.getElementById('continueBtn');

  // Event listeners para inputs
  welcomeInput.addEventListener('input', () => {
    updateCharacterCounts();
    saveConfig();
  });

  contextInput.addEventListener('input', () => {
    updateCharacterCounts();
    saveConfig();
  });

  promptInput.addEventListener('input', () => {
    updateCharacterCounts();
    saveConfig();
  });

  businessInput.addEventListener('input', () => {
    saveConfig();
  });

  businessInput.addEventListener('blur', () => {
    replaceBusinessName();
  });

  // Event listeners para ejemplos
  document.querySelectorAll('.prompt-example').forEach(example => {
    example.addEventListener('click', () => {
      const exampleType = example.dataset.example;
      loadExample(exampleType);
    });
  });

  // Botón volver
  backBtn.addEventListener('click', () => {
    saveConfig();
    window.location.href = 'myia-builder.html';
  });

  // Botón continuar
  continueBtn.addEventListener('click', () => {
    if (validateConfig()) {
      saveConfig();

      // Verificar si es coworker para saltar integraciones y payment
      const isCoworker = localStorage.getItem('coworkerSkipOAuth') === 'true';
      console.log('=== VERIFICANDO TIPO DE USUARIO ===');
      console.log('coworkerSkipOAuth:', localStorage.getItem('coworkerSkipOAuth'));
      console.log('isCoworker:', isCoworker);

      if (isCoworker) {
        console.log('🟢 COWORKER detectado - saltando integraciones y payment, yendo al resumen');

        // Guardar configuración de integraciones vacía
        const integrationsConfig = {
          sheets: { dbId: '', url: '', writeUsers: false, customSheets: [] },
          images: { uploaded: [] },
          gmail: { sender: '', replyTo: '', subject: '', template: '', sendType: 'immediate', aiSubject: true, aiBody: true, aiAttachments: false },
          calendar: { id: '', duration: 30, timezone: 'UTC', schedules: {} },
          functions: { prompt: '' }
        };
        localStorage.setItem('integrationsConfig', JSON.stringify(integrationsConfig));

        // Guardar configuración de payment como completada
        const paymentConfig = {
          plan: 'responde',
          paymentMethod: 'Coworker Free',
          googleConnected: true,
          googleEmail: 'Coworker (No OAuth)',
          paymentCompleted: true
        };
        localStorage.setItem('paymentConfig', JSON.stringify(paymentConfig));

        // Redirigir directo al resumen
        window.location.href = 'myia-summary.html';
      } else {
        console.log('🔵 USUARIO NORMAL detectado - flujo completo: integraciones → payment → resumen');
        // Flujo normal: ir a integraciones
        window.location.href = 'myia-integrations.html';
      }
    }
  });
}

// Inicializar al cargar la página
document.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  initEventListeners();
});
