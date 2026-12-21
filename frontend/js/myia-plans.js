let selectedPlan = null;
let billingType = 'monthly'; // 'monthly' or 'annual'

const planConfig = {
  responde: {
    aiModel: 'gemini-flash',
    monthlyPrice: 49000,
    annualPrice: 40833,
    annualTotal: 490000,
    messagesLimit: 1000,
    minimumMonths: 3,
    scopes: ['email', 'profile']
  },
  asiste: {
    aiModel: 'gemini-flash',
    monthlyPrice: 79000,
    annualPrice: 65833,
    annualTotal: 790000,
    messagesLimit: 2500,
    minimumMonths: 3,
    scopes: ['email', 'profile', 'https://www.googleapis.com/auth/spreadsheets']
  },
  automatiza: {
    aiModel: 'gemini-pro',
    monthlyPrice: 145000,
    annualPrice: 120833,
    annualTotal: 1450000,
    messagesLimit: 5000,
    minimumMonths: 6,
    scopes: ['email', 'profile', 'https://www.googleapis.com/auth/calendar']
  },
  intelligence: {
    aiModel: 'gemini-pro',
    monthlyPrice: 159000,
    annualPrice: 132500,
    annualTotal: 1590000,
    messagesLimit: 10000,
    minimumMonths: 6,
    scopes: ['email', 'profile', 'https://www.googleapis.com/auth/calendar', 'https://www.googleapis.com/auth/spreadsheets']
  }
};

function selectPlan(plan) {
  // Los planes normales pueden seleccionarse, Enterprise (plan 05) no
  if (!plan || plan === 'enterprise') {
    return;
  }

  selectedPlan = plan;

  // Actualizar UI
  document.querySelectorAll('.plan-card').forEach(card => {
    card.classList.remove('selected');
  });
  const selectedCard = document.querySelector(`[data-plan="${plan}"]`);
  if (selectedCard) {
    selectedCard.classList.add('selected');
  }

  // Habilitar botón continuar
  document.getElementById('continueBtn').disabled = false;
}

function toggleBilling() {
  const toggle = document.getElementById('billingToggle');
  const labels = document.querySelectorAll('.billing-toggle-label');

  billingType = billingType === 'monthly' ? 'annual' : 'monthly';

  // Actualizar toggle visual
  toggle.classList.toggle('active');

  // Actualizar labels
  labels.forEach(label => {
    label.classList.toggle('active', label.dataset.billing === billingType);
  });

  renderPrices();
}

// Pinta los precios en la moneda elegida (USD predeterminada, ARS opcional). Ver chatwith-pricing.js.
function renderPrices() {
  const P = window.ChatWithPricing;
  if (!P) return;
  const cur = P.currency();
  document.querySelectorAll('.plan-card').forEach(card => {
    const t = P.text(card.dataset.plan, billingType, cur);
    if (!t) return; // Enterprise (a medida)
    card.querySelector('.plan-price').innerHTML = `${t.price} <span>/mes</span>`;
    const total = card.querySelector('.plan-annual-total');
    if (total) {
      total.style.display = billingType === 'annual' ? 'block' : 'none';
      total.textContent = `Cobrado anualmente: ${t.annualTotal}`;
    }
    const unit = card.querySelector('.plan-unit');
    if (unit) unit.textContent = t.unit + (unit.classList.contains('plan-unit--best') ? ' · el más conveniente' : '');
  });
  document.querySelectorAll('[data-nudge]').forEach(el => { el.textContent = `${P.nudge(cur)} más`; });
  const foot = document.getElementById('currencyFoot');
  if (foot) foot.textContent = P.footNote(cur);
}

async function continueToDesign() {
  if (!selectedPlan) return;

  // Guardar plan seleccionado y tipo de facturación
  localStorage.setItem('selectedPlan', selectedPlan);
  localStorage.setItem('billingType', billingType);
  localStorage.setItem('billingCurrency', window.ChatWithPricing ? window.ChatWithPricing.currency() : 'USD');
  localStorage.setItem('planConfig', JSON.stringify(planConfig[selectedPlan]));

  // Limpiar flag de coworker (flujo normal)
  localStorage.removeItem('coworkerSkipOAuth');
  localStorage.removeItem('isCoworker');

  console.log('Flujo con pago al inicio iniciado');
  console.log('Plan seleccionado:', selectedPlan);
  console.log('Tipo de facturación:', billingType);

  // Flujo nuevo: primero se diseña el asistente y se paga al final (paso Revisar → Pago)
  window.location.href = 'myia-builder.html';
}

// ========================================================================
// MODO PRUEBA (TEMPORAL) - ELIMINAR ESTE BLOQUE COMPLETO CUANDO TERMINE
// ========================================================================
async function trialMode() {
  console.log('=== FUNCIÓN TRIAL MODE INICIADA ===');
  
  // Usar intelligence por defecto (o el plan seleccionado)
  const plan = selectedPlan || 'intelligence';
  console.log('Plan a usar:', plan);
  console.log('selectedPlan:', selectedPlan);
  
  // Guardar plan seleccionado (mensual por defecto)
  localStorage.setItem('selectedPlan', plan);
  localStorage.setItem('billingType', 'monthly');
  localStorage.setItem('planConfig', JSON.stringify(planConfig[plan]));
  console.log('localStorage.setItem executed for plan:', plan);
  
  // Marcar como pago completado (simulado)
  localStorage.setItem('paymentCompleted', 'true');
  localStorage.setItem('paymentConfig', JSON.stringify({
    paymentCompleted: true,
    paymentMethod: 'trial',
    paymentPlan: plan
  }));
  console.log('paymentConfig guardado:', JSON.stringify({
    paymentCompleted: true,
    paymentMethod: 'trial',
    paymentPlan: plan
  }));
  
  // Limpiar flags
  localStorage.removeItem('coworkerSkipOAuth');
  localStorage.removeItem('isCoworker');
  
  console.log('=== MODO PRUEBA CONFIGURADO ===');
  console.log('Plan:', plan);
  console.log('Pago: Simulado (trial)');
  console.log('Redirigiendo a builder...');
  
  // Redirigir directamente al builder
  window.location.href = 'myia-builder.html';
}

// Hacer la función global para que funcione con onclick
window.trialMode = trialMode;
// ========================================================================
// FIN MODO PRUEBA (TEMPORAL)
// ========================================================================

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
  // Moneda: USD por defecto, con opción de ver en pesos
  if (window.ChatWithPricing) {
    window.ChatWithPricing.onChange(renderPrices);
    window.ChatWithPricing.bindSwitch(document.getElementById('currencySwitch'));
    renderPrices();
    window.ChatWithPricing.refresh();
  }

  // Agregar listeners a las tarjetas de planes
  document.querySelectorAll('.plan-card').forEach(card => {
    card.addEventListener('click', () => {
      selectPlan(card.dataset.plan);
    });
  });

  // Listener para el toggle de facturación
  const billingToggle = document.getElementById('billingToggle');
  if (billingToggle) {
    billingToggle.addEventListener('click', toggleBilling);
  }

  // Listener para labels de facturación
  document.querySelectorAll('.billing-toggle-label').forEach(label => {
    label.addEventListener('click', () => {
      if (label.dataset.billing !== billingType) {
        toggleBilling();
      }
    });
  });

  // Listener para el botón continuar
  const continueBtn = document.getElementById('continueBtn');
  if (continueBtn) {
    continueBtn.addEventListener('click', continueToDesign);
  }

  // Listener para el botón prueba (trial)
  const trialBtn = document.getElementById('trialBtn');
  if (trialBtn) {
    trialBtn.addEventListener('click', () => {
      console.log('=== BOTÓN PRUEBA CLICKEADO ===');
      trialMode();
    });
    console.log('Botón prueba encontrado y listener agregado');
  } else {
    console.error('Botón prueba NO encontrado');
  }

  // Listener para el botón volver
  const backBtn = document.getElementById('backBtn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      window.location.href = 'myia-home.html';
    });
  }
});
