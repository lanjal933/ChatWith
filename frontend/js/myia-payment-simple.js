// Configuración de planes - NUEVO MODELO SaaS MRR
const PLAN_PRICES = {
  responde: {
    name: '01 - Responde',
    monthly: '$49.000/mes',
    annual: '$40.833/mes (anual)',
    annualTotal: '$490.000',
    aiModel: 'Gemini Flash',
    messagesLimit: '1.000 mensajes/mes'
  },
  asiste: {
    name: '02 - Asiste',
    monthly: '$79.000/mes',
    annual: '$65.833/mes (anual)',
    annualTotal: '$790.000',
    aiModel: 'Gemini Flash',
    messagesLimit: '2.500 mensajes/mes'
  },
  automatiza: {
    name: '03 - Automatiza',
    monthly: '$145.000/mes',
    annual: '$120.833/mes (anual)',
    annualTotal: '$1.450.000',
    aiModel: 'Gemini Pro',
    messagesLimit: '5.000 mensajes/mes'
  },
  intelligence: {
    name: '04 - Intelligence',
    monthly: '$159.000/mes',
    annual: '$132.500/mes (anual)',
    annualTotal: '$1.590.000',
    aiModel: 'Gemini Pro',
    messagesLimit: '10.000 mensajes/mes'
  }
};

// Función para obtener el click_id de Tapfiliate
function getTapfiliateClickId() {
  try {
    // Intentar obtener el click_id de la función de Tapfiliate
    if (typeof tap !== 'undefined' && tap.getClickId) {
      const clickId = tap.getClickId();
      console.log('Click ID de Tapfiliate:', clickId);
      return clickId;
    }

    // Intentar buscar en cookies (método alternativo)
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'tap_click_id' || name === 'tapfiliate_click_id') {
        console.log('Click ID encontrado en cookies:', value);
        return value;
      }
    }

    console.log('No se encontró click_id de Tapfiliate');
    return null;
  } catch (error) {
    console.error('Error al obtener click_id de Tapfiliate:', error);
    return null;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  console.log('=== CARGANDO PÁGINA DE PAGO ===');

  // Obtener el plan seleccionado
  const plan = localStorage.getItem('selectedPlan');

  if (!plan) {
    console.error('No hay plan seleccionado');
    alert('Error: No hay plan seleccionado. Por favor regresa a la selección de planes.');
    window.location.href = 'myia-plans.html';
    return;
  }

  console.log('Plan seleccionado:', plan);

  // Mostrar información del plan
  const planInfo = PLAN_PRICES[plan];
  const billingType = localStorage.getItem('billingType') || 'monthly';

  // Moneda: USD (PayPal) solo si el backend ya tiene PayPal configurado; si no, se cobra en pesos (Mercado Pago).
  const pricing = window.ChatWithPricing;
  const mpBlock = document.getElementById('mpBlock');
  const paypalBlock = document.getElementById('paypalBlock');
  const currencyNote = document.getElementById('currencyNote');
  const paypalMsg = document.getElementById('paypalMsg');
  let paypalEnabled = false;
  let paypalDrawn = false;
  let ready = false; // hasta saber si PayPal está habilitado no se muestra ningún botón (evita el salto de moneda)
  mpBlock.hidden = true;

  function showPaypalMsg(text) {
    paypalMsg.textContent = text || '';
    paypalMsg.hidden = !text;
  }

  function drawPaypal() {
    if (paypalDrawn || !window.ChatWithPayPal) return;
    paypalDrawn = true;
    const builderConfig = JSON.parse(localStorage.getItem('builderConfig') || '{}');
    window.ChatWithPayPal.render('#paypalButtons', {
      plan,
      billingType,
      pageId: localStorage.getItem('pendingPageId') || builderConfig.tempPageId || null,
      clickId: getTapfiliateClickId(),
      onError: (err) => showPaypalMsg((err && err.message) || 'No pudimos completar el pago con PayPal.'),
      onCancel: () => showPaypalMsg('Cancelaste el pago. Cuando quieras, podés volver a intentarlo.')
    }).catch((err) => {
      paypalDrawn = false;
      showPaypalMsg((err && err.message) || 'No pudimos cargar PayPal.');
    });
  }

  function paint() {
    const wantsUsd = !!pricing && pricing.currency() === 'USD';
    const usd = wantsUsd && paypalEnabled;

    if (planInfo) {
      document.getElementById('planName').textContent = planInfo.name;
      if (usd) {
        const t = pricing.text(plan, billingType, 'USD');
        document.getElementById('implementationPrice').textContent = t.price + '/mes' + (billingType === 'annual' ? ' (anual)' : '');
        document.getElementById('monthlyPrice').textContent = billingType === 'annual' ? t.annualTotal + ' (cobrado anualmente)' : 'Facturación mensual';
      } else if (billingType === 'annual') {
        document.getElementById('implementationPrice').textContent = planInfo.annual;
        document.getElementById('monthlyPrice').textContent = planInfo.annualTotal + ' (cobrado anualmente)';
      } else {
        document.getElementById('implementationPrice').textContent = planInfo.monthly;
        document.getElementById('monthlyPrice').textContent = 'Facturación mensual';
      }
      document.getElementById('aiModel').textContent = planInfo.aiModel;
      document.getElementById('tokenLimit').textContent = planInfo.messagesLimit;
      const months = (plan === 'automatiza' || plan === 'intelligence') ? 6 : 3;
      const commit = document.getElementById('commitNote');
      if (commit) commit.textContent = 'Permanencia mínima de ' + months + ' meses. Podés cancelar cuando quieras desde "Mis asistentes" y los cobros se cortan al instante, y la permanencia mínima se respeta según los términos legales.';
    }

    currencyNote.hidden = !(ready && wantsUsd && !paypalEnabled);
    currencyNote.textContent = 'El pago en dólares todavía no está habilitado: por ahora se cobra en pesos con Mercado Pago.';
    mpBlock.hidden = !ready || usd;
    paypalBlock.hidden = !ready || !usd;
    if (ready && usd) drawPaypal();
  }

  if (pricing) {
    pricing.bindSwitch(document.getElementById('currencySwitch'));
    pricing.onChange(paint);
    pricing.refresh();
  } else {
    document.getElementById('currencySwitch').hidden = true;
  }
  paint();

  (window.ChatWithPayPal ? window.ChatWithPayPal.isEnabled() : Promise.resolve(false))
    .catch(() => false)
    .then((enabled) => {
      paypalEnabled = !!enabled;
      ready = true;
      paint();
    });

  // Event listener para el botón de Mercado Pago
  document.getElementById('mercadopagoBtn').addEventListener('click', async () => {
    console.log('Botón de pago clickeado');

    // Obtener email del input
    const payerEmail = document.getElementById('payerEmail').value;

    if (!payerEmail || !payerEmail.includes('@')) {
      alert('Email inválido. Por favor ingresa un email válido.');
      return;
    }

    const btn = document.getElementById('mercadopagoBtn');
    btn.disabled = true;
    btn.textContent = 'Procesando...';

    try {
      // Obtener el click_id de Tapfiliate
      const clickId = getTapfiliateClickId();

      // El usuario lo identifica el backend con el token de sesión (authToken).
      // Si ya se creó un borrador en un intento anterior, se reutiliza.
      const builderConfig = JSON.parse(localStorage.getItem('builderConfig') || '{}');
      const pageId = localStorage.getItem('pendingPageId') || builderConfig.tempPageId || null;

      // Obtener tipo de facturación
      const billingType = localStorage.getItem('billingType') || 'monthly';

      console.log('Datos para crear suscripción:', {
        plan,
        pageId,
        payerEmail,
        clickId,
        billingType
      });

      // Crear suscripción en el backend
      const API_URL = window.API_CONFIG?.backendUrl || 'https://crysantem-backend.onrender.com';
      const response = await fetch(`${API_URL}/api/myia/create-subscription`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          plan,
          pageId,
          payerEmail,
          clickId,
          billingType
        })
      });

      const result = await response.json();

      if (result.success) {
        console.log('Suscripción creada exitosamente');
        console.log('Init Point:', result.initPoint);

        // Guardar el borrador creado por el backend para el paso Resumen
        if (result.pageId) localStorage.setItem('pendingPageId', result.pageId);

        // Redirigir a Mercado Pago
        window.location.href = result.initPoint;
      } else {
        console.error('Error al crear suscripción:', result.error);
        alert(result.code === 'PLAN_NOT_PURCHASABLE' ? 'Ese plan se contrata hablando con ventas por WhatsApp.' : (result.error || 'No pudimos iniciar el pago.'));
        btn.disabled = false;
        btn.textContent = 'Pagar con Mercado Pago';
      }
    } catch (error) {
      console.error('Error al procesar pago:', error);
      alert('Error al procesar el pago. Por favor intenta nuevamente.');
      btn.disabled = false;
      btn.textContent = 'Pagar con Mercado Pago';
    }
  });
});
