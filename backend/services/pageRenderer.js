// Renderizado HTML de las páginas públicas de Hablaris (GET /api/myia/render/:slug).
// Recibe la config YA saneada por sanitizePageConfig() de lib/html.js.
function generatePageHTML(config, webhookUrl) {
  const titleFont = config.title_font || config.font_family;
  const socialLinks = config.social_links || {};
  const socialLinksHTML = Object.entries(socialLinks).map(([network, url]) => {
    if (!url) return '';
    const icons = { facebook: 'FB', instagram: 'IG', linkedin: 'LI', twitter: 'TW' };
    return `<a href="${url}" target="_blank" style="color: white; text-decoration: none; margin: 0 10px; padding: 8px 16px; background: rgba(255,255,255,0.1); border-radius: 20px; font-size: 0.85rem;">${icons[network] || network}</a>`;
  }).join('');

  const getHeaderStyle = () => {
    const isLight = config.header_theme === 'light';
    const textColor = isLight ? '#1a1a1a' : 'white';
    const linkColor = isLight ? '#0066cc' : '#00ff8c';
    return `color: ${textColor};`;
  };

  const getBackground = () => {
    if (config.background_type === 'gradient' && config.background_gradient) {
      return `linear-gradient(135deg, ${config.background_color} 0%, ${config.background_gradient} 100%)`;
    }
    if (config.background_type === 'glow' && config.glow_color) {
      return `radial-gradient(ellipse at top right, ${config.glow_color}33 0%, transparent 50%), ${config.background_color}`;
    }
    return config.background_color || '#050505';
  };

  const getBorderRadius = () => {
    return `${config.border_radius || 12}px`;
  };

  const getChatStyle = () => {
    if (config.chat_box_design === 'classic') return `background: rgba(20, 20, 20, 0.95); color: #ffffff; border: 2px solid ${config.chat_box_color};`;
    if (config.chat_box_design === 'minimal') return `background: transparent; color: white; border: 1px solid rgba(255,255,255,0.3);`;
    if (config.chat_box_design === 'neon') return `background: ${config.chat_box_color}30; color: white; border: 1px solid ${config.chat_box_color}50; box-shadow: 0 0 15px ${config.chat_box_color}40;`;
    if (config.chat_box_design === 'glass') return `background: rgba(255,255,255,0.1); color: white; backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,0.2);`;
    return `background: ${config.chat_box_color}20; color: white;`;
  };

  const getInputStyle = () => {
    if (config.chat_box_design === 'classic') return `background: rgba(0,0,0,0.05); border: 1px solid rgba(0,0,0,0.2); color: #1a1a1a;`;
    return `background: rgba(255,255,255,0.1); border: none; color: white;`;
  };

  const getPlaceholderStyle = () => {
    if (config.chat_box_design === 'classic') return `color: rgba(0,0,0,0.4);`;
    return `color: rgba(255,255,255,0.5);`;
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https: http:; connect-src 'self' https://cdn.jsdelivr.net;">
  <title>${config.business_name || 'Agente IA'}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: ${getBackground()}; font-family: 'Inter', sans-serif; color: white; min-height: 100vh; }
    .container { min-height: 100vh; display: flex; flex-direction: column; padding: 40px; }
    .header { width: 100%; max-width: 800px; margin: 0 auto 40px; border-radius: 0; background: ${config.header_color || 'rgba(0,0,0,0.3)'}; display: flex; align-items: center; gap: 20px; padding: 20px; ${getHeaderStyle()} }
    .logo { width: 80px; height: 80px; object-fit: contain; border-radius: 8px; }
    h1 { font-family: ${titleFont}; font-size: ${config.header_title_size || '2rem'}; font-weight: 700; ${getHeaderStyle()} }
    .content { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; max-width: 800px; margin: 0 auto; }
    .chat-section { padding: 40px; background: rgba(0,0,0,0.1); border-radius: 12px; width: 100%; }
    .chat-wrapper { max-width: 600px; margin: 0 auto; width: 100%; }
    .chat { background: rgba(0,0,0,0.8); border-radius: ${getBorderRadius()}; overflow: hidden; ${getChatStyle()} box-shadow: 0 10px 40px rgba(0,0,0,0.3); }
    .chat-header { padding: 20px; font-weight: 600; font-size: 1.1rem; border-bottom: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; gap: 12px; }
    .chat-status { width: 10px; height: 10px; background: #00ff8c; border-radius: 50%; }
    .chat-messages { padding: 20px; max-height: 400px; overflow-y: auto; min-height: 300px; }
    .chat-bubble { padding: 14px 18px; border-radius: ${getBorderRadius()}; margin-bottom: 16px; max-width: 85%; line-height: 1.5; }
    .chat-bubble.ai { background: ${config.chat_box_color}40; margin-right: auto; }
    .chat-bubble.user { background: rgba(255,255,255,0.1); margin-left: auto; }
    .chat-input { padding: 16px; border-top: 1px solid rgba(255,255,255,0.1); display: flex; gap: 12px; }
    .chat-input input { flex: 1; padding: 12px 16px; ${getInputStyle()} border-radius: 20px; font-size: 0.95rem; }
    .chat-input input::placeholder { ${getPlaceholderStyle()} }
    .chat-input button { padding: 12px 20px; background: ${config.chat_box_color}; border: none; border-radius: 20px; color: black; font-weight: 600; cursor: pointer; }
    .chat-input button:hover { opacity: 0.9; }
    .footer { margin-top: 20px; padding: 20px; text-align: center; font-size: 0.85rem; color: rgba(255,255,255,0.5); border-top: 1px solid rgba(255,255,255,0.1); }
    .social-links { margin-top: 16px; display: flex; justify-content: center; gap: 8px; }

    /* Navbar styles */
    .navbar { position: fixed; top: 0; left: 0; right: 0; background: rgba(5, 5, 5, 0.9); backdrop-filter: blur(10px); border-bottom: 1px solid rgba(255, 255, 255, 0.1); z-index: 1000; padding: 15px 40px; }
    .navbar-content { display: flex; justify-content: space-between; align-items: center; max-width: 1200px; margin: 0 auto; }
    .navbar-logo { display: flex; align-items: center; gap: 10px; text-decoration: none; color: white; font-weight: 600; }
    .navbar-logo-img { height: 30px; }
    .navbar-auth { position: relative; }
    .navbar-auth-btn { background: transparent; color: rgba(255, 255, 255, 0.7); font-size: 0.9rem; padding: 8px 16px; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 4px; transition: all 0.3s ease; cursor: pointer; }
    .navbar-auth-btn:hover { color: white; border-color: rgba(255, 255, 255, 0.2); }
    .navbar-dropdown { position: absolute; top: 100%; right: 0; margin-top: 8px; background: rgba(16, 16, 16, 0.95); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 8px; min-width: 180px; opacity: 0; visibility: hidden; transform: translateY(-10px); transition: all 0.3s ease; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5); }
    .navbar-dropdown.active { opacity: 1; visibility: visible; transform: translateY(0); }
    .navbar-dropdown-item { display: block; width: 100%; text-align: left; padding: 8px 16px; color: rgba(255, 255, 255, 0.7); font-size: 0.9rem; border-radius: 4px; transition: all 0.3s ease; background: none; border: none; cursor: pointer; }
    .navbar-dropdown-item:hover { background: rgba(0, 255, 140, 0.1); color: #00ff8c; }
    .navbar-dropdown-logout { color: #ff4444 !important; }
    .navbar-dropdown-logout:hover { background: rgba(255, 68, 68, 0.1) !important; color: #ff4444 !important; }

    /* Responsive */
    @media (max-width: 768px) {
      .navbar { padding: 12px 20px; }
      .navbar-content { max-width: 100%; }
      .navbar-logo-img { height: 24px; }
      .navbar-logo span { font-size: 0.9rem; }
      .container { padding: 20px; padding-top: 100px; }
      .header { padding: 16px; margin-bottom: 20px; }
      .logo { width: 60px; height: 60px; }
      h1 { font-size: 1.5rem; }
      .chat-section { padding: 20px; }
      .chat-wrapper { padding: 0; }
      .chat { border-radius: 8px; }
      .chat-messages { max-height: 300px; min-height: 200px; }
      .chat-bubble { padding: 12px 14px; font-size: 0.9rem; }
      .chat-input { padding: 12px; }
      .chat-input input { padding: 10px 14px; font-size: 0.9rem; }
      .chat-input button { padding: 10px 16px; font-size: 0.85rem; }
      .modal-content { padding: 20px; margin: 20px; }
      .modal-title { font-size: 1.2rem; }
    }

    @media (max-width: 480px) {
      .navbar { padding: 10px 16px; }
      .navbar-logo-img { height: 20px; }
      .container { padding: 16px; padding-top: 80px; }
      .header { padding: 12px; }
      .logo { width: 50px; height: 50px; }
      h1 { font-size: 1.2rem; }
      .chat-section { padding: 16px; }
      .chat-messages { max-height: 250px; min-height: 150px; }
      .chat-bubble { padding: 10px 12px; font-size: 0.85rem; }
      .footer { font-size: 0.75rem; }
      .chart-container { padding: 12px; }
      .plan-card { padding: 16px; }
      .info-box { padding: 12px; }
    }

    /* Modal styles */
    .modal { display: none; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.8); align-items: center; justify-content: center; padding: 20px; z-index: 2000; }
    .modal.active { display: flex; }
    .modal-content { background: rgba(16, 16, 16, 0.95); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 16px; padding: 32px; max-width: 450px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4); }
    .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
    .modal-title { font-size: 1.5rem; font-weight: 700; color: white; }
    .modal-close { background: none; color: rgba(255, 255, 255, 0.5); font-size: 1.5rem; padding: 8px; transition: color 0.3s ease; border: none; cursor: pointer; }
    .modal-close:hover { color: #00ff8c; }
    .form-group { margin-bottom: 16px; }
    .form-group label { display: block; margin-bottom: 8px; color: rgba(255, 255, 255, 0.7); font-size: 0.9rem; }
    .form-group input { width: 100%; padding: 12px 16px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; color: white; font-size: 0.95rem; transition: all 0.3s ease; }
    .form-group input:focus { outline: none; border-color: #00ff8c; background: rgba(255, 255, 255, 0.1); }
    .form-group input::placeholder { color: rgba(255, 255, 255, 0.3); }
    .form-error { color: #ff4444; font-size: 0.85rem; margin-top: 4px; display: none; }
    .btn { padding: 12px 24px; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; transition: all 0.3s ease; font-size: 0.95rem; }
    .btn-primary { background: #00ff8c; color: black; }
    .btn-primary:hover { background: #00e67a; transform: translateY(-1px); }
    .btn-full { width: 100%; }
    .auth-tabs { display: flex; gap: 8px; margin-bottom: 20px; }
    .auth-tab { flex: 1; padding: 10px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; color: rgba(255, 255, 255, 0.7); cursor: pointer; transition: all 0.3s ease; font-size: 0.85rem; }
    .auth-tab.active { background: rgba(0, 255, 140, 0.1); border-color: #00ff8c; color: #00ff8c; }
    .auth-tab-content { display: none; }
    .auth-tab-content:first-child { display: block; }

    @keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
    @keyframes slideOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }

    /* Markdown Components Styles */
    .plan-card {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      padding: 20px;
      margin: 16px 0;
    }
    .plan-card.plan-highlight {
      border-color: #00ff88;
      background: rgba(0, 255, 136, 0.1);
    }
    .plan-header {
      margin-bottom: 16px;
    }
    .plan-name {
      font-size: 1.2rem;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .plan-price {
      font-size: 1.5rem;
      font-weight: 700;
      color: #00ff8c;
    }
    .plan-features {
      list-style: none;
      padding: 0;
    }
    .plan-features li {
      padding: 8px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    }
    .plan-features li:last-child {
      border-bottom: none;
    }

    .chart-container {
      margin: 20px 0;
      padding: 20px;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }

    .info-box {
      padding: 16px;
      border-radius: 8px;
      margin: 16px 0;
      border-left: 4px solid;
    }
    .info-box.info {
      background: rgba(72, 202, 228, 0.1);
      border-color: #48cae4;
    }
    .info-box.success {
      background: rgba(0, 255, 136, 0.1);
      border-color: #00ff8c;
    }
    .info-box.warning {
      background: rgba(255, 165, 0, 0.1);
      border-color: #ffa500;
    }
    .info-box.error {
      background: rgba(255, 68, 68, 0.1);
      border-color: #ff4444;
    }
    .info-box.tip {
      background: rgba(157, 78, 221, 0.1);
      border-color: #9d4edd;
    }

    .whatsapp-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 12px 24px;
      background: #25D366;
      color: white;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 600;
      margin: 16px 0;
      transition: transform 0.2s;
    }
    .whatsapp-btn:hover {
      transform: translateY(-2px);
    }

    .markdown-image {
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      margin: 16px 0;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }

    .chat-bubble h1,
    .chat-bubble h2,
    .chat-bubble h3 {
      margin-top: 16px;
      margin-bottom: 8px;
    }
    .chat-bubble h1 { font-size: 1.5rem; }
    .chat-bubble h2 { font-size: 1.3rem; }
    .chat-bubble h3 { font-size: 1.1rem; }
    .chat-bubble p { margin-bottom: 8px; }
    .chat-bubble ul, .chat-bubble ol { margin: 8px 0; padding-left: 20px; }
    .chat-bubble li { margin-bottom: 4px; }
    .chat-bubble code {
      background: rgba(255, 255, 255, 0.1);
      padding: 2px 6px;
      border-radius: 4px;
      font-family: monospace;
    }
    .chat-bubble a { color: #00ff8c; text-decoration: underline; }
  </style>
</head>
<body>
  <nav class="navbar">
    <div class="navbar-content">
      <a href="/" class="navbar-logo">
        <img src="/images/New_Logo_White.png" alt="Crysantem" class="navbar-logo-img">
        <span>CRYSANTEM</span>
      </a>
      <div class="navbar-auth">
        <button id="authBtn" class="navbar-auth-btn">Account</button>
        <div id="authDropdown" class="navbar-dropdown">
          <button id="logoutBtn" class="navbar-dropdown-item navbar-dropdown-logout">Cerrar sesión</button>
        </div>
      </div>
    </div>
  </nav>

  <div class="container" style="padding-top: 100px;">
    <div class="header">
      ${config.logo_url ? `<img src="${config.logo_url}" class="logo">` : ''}
      <h1>${config.business_name || 'Mi Negocio'}</h1>
    </div>

    <div class="content"></div>

    <div class="chat-section">
      <div class="chat-wrapper">
        <div class="chat">
          <div class="chat-header"><div class="chat-status"></div><span>Asistente Virtual</span></div>
          <div class="chat-messages"><div class="chat-bubble ai">${config.welcome_message || 'Hola, ¿en qué puedo ayudarte?'}</div></div>
          <div class="chat-input"><input type="text" placeholder="Escribe tu mensaje..."><button>Enviar</button></div>
        </div>
      </div>
    </div>

    ${config.show_footer !== false ? `
    <div class="footer">
      Powered by Crysantem Intelligence
      ${socialLinksHTML ? `<div class="social-links">${socialLinksHTML}</div>` : ''}
    </div>
    ` : ''}
  </div>

  <div id="authModal" class="modal">
    <div class="modal-content">
      <div class="modal-header">
        <h3 class="modal-title">Iniciar Sesión</h3>
        <button class="modal-close">×</button>
      </div>
      <form id="authForm"></form>
    </div>
  </div>

  <script src="/js/myia-auth.js?v=1.4"></script>
  <script>
    // Markdown Renderer - Simplificado para páginas Hablaris
    class MarkdownRenderer {
      constructor() {
        this.chartCounter = 0;
      }

      render(markdown) {
        if (!markdown) return '';
        let html = markdown;
        html = this.processPlanComponents(html);
        html = this.processChartComponents(html);
        html = this.processNewChartComponents(html);
        html = this.processColorBoxes(html);
        html = this.processButtons(html);
        html = this.processLinks(html);
        html = this.processInfoComponents(html);
        html = this.processWhatsAppComponents(html);
        html = this.processMarkdownImages(html);
        html = this.processStandardMarkdown(html);
        return html;
      }

      processPlanComponents(text) {
        const planRegex = /\[PLAN\s+name="([^"]+)"\s+price="([^"]+)"(?:\s+highlight=(true|false))?\]([\s\S]*?)\[\/PLAN\]/g;
        return text.replace(planRegex, (match, name, price, highlight, features) => {
          const isHighlighted = highlight === 'true';
          const featureList = features.trim().split('\n').map(f => f.replace(/^-\s*/, '').trim()).filter(f => f);
          return \`
            <div class="plan-card \${isHighlighted ? 'plan-highlight' : ''}">
              <div class="plan-header">
                <h3 class="plan-name">\${name}</h3>
                <div class="plan-price">\${price}</div>
              </div>
              <ul class="plan-features">
                \${featureList.map(f => \`<li>\${f}</li>\`).join('')}
              </ul>
            </div>
          \`;
        });
      }

      processChartComponents(text) {
        const chartRegex = /\[CHART\s+type="(\w+)"(?:\s+id="([^"]+)")?\]([\s\S]*?)\[\/CHART\]/g;
        return text.replace(chartRegex, (match, type, customId, jsonData) => {
          const sanitizedId = customId ? customId.replace(/\\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '') : \`chart-\${this.chartCounter++}\`;
          try {
            const data = JSON.parse(jsonData.trim());
            if (!window.pendingCharts) window.pendingCharts = [];
            window.pendingCharts.push({ id: sanitizedId, type, data });
            return \`<div class="chart-container"><canvas id="\${sanitizedId}"></canvas></div>\`;
          } catch (e) {
            return \`<div class="error-box">Error al procesar el gráfico</div>\`;
          }
        });
      }

      processNewChartComponents(text) {
        const chartRegex = /:::grafico-(\\w+)\\n((?::::[a-z]+\\s+[^\\n]+\\n)*):::/g;
        return text.replace(chartRegex, (match, chartType, paramsBlock) => {
          const chartId = \`chart-\${this.chartCounter++}\`;
          const params = {};
          const paramLines = paramsBlock.trim().split('\\n');

          for (const line of paramLines) {
            const match = line.match(/^:::([a-z]+)\\s+(.+)$/);
            if (match) {
              const key = match[1];
              const value = match[2].trim();

              if (key === 'datos') {
                try {
                  params.data = JSON.parse(value);
                } catch (e) {
                  params.data = {};
                }
              } else if (key === 'etiqueta') {
                if (!params.labels) params.labels = [];
                params.labels.push(value);
              } else {
                params[key] = value;
              }
            }
          }

          const typeMap = { 'line': 'line', 'bar': 'bar', 'pie': 'pie', 'doughnut': 'doughnut', 'area': 'line' };
          const chartJsType = typeMap[chartType] || 'line';

          const colorMap = {
            'morado': { border: '#9b59b6', bg: 'rgba(155, 89, 182, 0.2)' },
            'verde': { border: '#2ecc71', bg: 'rgba(46, 204, 113, 0.2)' },
            'azul': { border: '#3498db', bg: 'rgba(52, 152, 219, 0.2)' },
            'rojo': { border: '#e74c3c', bg: 'rgba(231, 76, 60, 0.2)' },
            'naranja': { border: '#f39c12', bg: 'rgba(243, 156, 18, 0.2)' },
            'amarillo': { border: '#f1c40f', bg: 'rgba(241, 196, 15, 0.2)' },
            'cyan': { border: '#00bcd4', bg: 'rgba(0, 188, 212, 0.2)' },
            'rosa': { border: '#e91e63', bg: 'rgba(233, 30, 99, 0.2)' },
            'gris': { border: '#95a5a6', bg: 'rgba(149, 165, 166, 0.2)' }
          };

          const colors = colorMap[params.color] || colorMap['morado'];
          const labels = Object.keys(params.data || {});
          const values = Object.values(params.data || {});

          const chartData = {
            labels: labels,
            datasets: [{
              label: params.titulo || 'Gráfico',
              data: values,
              borderColor: colors.border,
              backgroundColor: colors.bg,
              borderWidth: 2,
              fill: chartJsType === 'line',
              tension: 0.4
            }]
          };

          const chartOptions = {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
              title: {
                display: !!params.titulo,
                text: params.titulo || '',
                color: '#fff'
              },
              legend: {
                labels: { color: '#fff' }
              }
            },
            scales: chartJsType === 'line' || chartJsType === 'bar' ? {
              x: {
                display: true,
                title: {
                  display: !!params.labels?.[0],
                  text: params.labels?.[0] || '',
                  color: '#fff'
                },
                ticks: { color: '#fff' },
                grid: { color: 'rgba(255, 255, 255, 0.1)' }
              },
              y: {
                display: true,
                title: {
                  display: !!params.labels?.[1],
                  text: params.labels?.[1] || '',
                  color: '#fff'
                },
                ticks: { color: '#fff' },
                grid: { color: 'rgba(255, 255, 255, 0.1)' }
              }
            } : {}
          };

          if (!window.pendingCharts) window.pendingCharts = [];
          window.pendingCharts.push({
            id: chartId,
            type: chartJsType,
            data: chartData,
            options: chartOptions
          });

          return \`<div class="chart-container" style="margin: 20px 0;"><canvas id="\${chartId}"></canvas></div>\`;
        });
      }

      processColorBoxes(text) {
        const boxRegex = /:::caja-(\\w+)\\n([\\s\\S]*?)\\n(?=:::|$)/g;
        const colorMap = {
          'morado': { bg: 'rgba(155, 89, 182, 0.2)', border: '#9b59b6' },
          'verde': { bg: 'rgba(46, 204, 113, 0.2)', border: '#2ecc71' },
          'azul': { bg: 'rgba(52, 152, 219, 0.2)', border: '#3498db' },
          'rojo': { bg: 'rgba(231, 76, 60, 0.2)', border: '#e74c3c' },
          'naranja': { bg: 'rgba(243, 156, 18, 0.2)', border: '#f39c12' },
          'amarillo': { bg: 'rgba(241, 196, 15, 0.2)', border: '#f1c40f' },
          'gris': { bg: 'rgba(149, 165, 166, 0.2)', border: '#95a5a6' }
        };

        return text.replace(boxRegex, (match, color, content) => {
          const colors = colorMap[color] || colorMap['azul'];
          return \`
            <div class="color-box" style="
              background: \${colors.bg};
              border-left: 4px solid \${colors.border};
              padding: 16px;
              margin: 12px 0;
              border-radius: 4px;
            ">
              \${content.trim()}
            </div>
          \`;
        });
      }

      processButtons(text) {
        const buttonRegex = /:::boton\\s+([^\\s]+)\\s+(https?:\\/\\/[^\\s]+|wa\\.me\\/[^\\s]+|mailto:[^\\s]+|tel:[^\\s]+)/g;
        return text.replace(buttonRegex, (match, text, action) => {
          let href = action;
          let bgColor = '#00ff88';
          let textColor = '#000';

          if (action.startsWith('wa.me') || action.startsWith('https://wa.me')) {
            bgColor = '#25D366';
            textColor = '#fff';
            if (!action.startsWith('https://')) {
              href = \`https://\${action}\`;
            }
          } else if (action.startsWith('mailto:')) {
            bgColor = '#3498db';
            textColor = '#fff';
          } else if (action.startsWith('tel:')) {
            bgColor = '#2ecc71';
            textColor = '#fff';
          } else if (action.startsWith('http')) {
            bgColor = '#00ff88';
            textColor = '#000';
          }

          return \`
            <a href="\${href}" target="_blank" class="action-button" style="
              display: inline-block;
              background: \${bgColor};
              color: \${textColor};
              padding: 12px 24px;
              border-radius: 8px;
              text-decoration: none;
              margin: 8px 4px;
              font-weight: 600;
            ">
              \${text}
            </a>
          \`;
        });
      }

      processLinks(text) {
        const linkRegex = /:::enlace\\s+([^\\s]+)\\s+(https?:[^\\s]+)/g;
        return text.replace(linkRegex, (match, text, url) => {
          return \`
            <a href="\${url}" target="_blank" class="action-link" style="
              display: inline-block;
              background: rgba(255, 255, 255, 0.1);
              color: #00ff88;
              padding: 12px 24px;
              border-radius: 8px;
              text-decoration: none;
              margin: 8px 4px;
              border: 1px solid #00ff88;
            ">
              \${text}
            </a>
          \`;
        });
      }

      processInfoComponents(text) {
        const infoRegex = /\[INFO\s+type="(info|success|warning|error|tip)"\]([\s\S]*?)\[\/INFO\]/g;
        return text.replace(infoRegex, (match, type, content) => {
          return \`<div class="info-box \${type}">\${content.trim()}</div>\`;
        });
      }

      processWhatsAppComponents(text) {
        const whatsappRegex = /\[WHATSAPP\s+phone="([^"]+)"(?:\s+message="([^"]*)")?\/\]/g;
        return text.replace(whatsappRegex, (match, phone, message) => {
          const msg = message ? encodeURIComponent(message) : '';
          return \`<a href="https://wa.me/\${phone}\${msg ? '?text=' + msg : ''}" target="_blank" class="whatsapp-btn">WhatsApp</a>\`;
        });
      }

      processMarkdownImages(text) {
        const imageRegex = /!\\[([^\\]]*)\\]\\(markdown:([^)]+)\\)/g;
        return text.replace(imageRegex, (match, alt, filename) => {
          return \`<img src="/IMG/imagenes_markdown/\${filename}" alt="\${alt}" class="markdown-image">\`;
        });
      }

      processStandardMarkdown(text) {
        // Headers
        text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>');
        text = text.replace(/^## (.+)$/gm, '<h2>$1</h2>');
        text = text.replace(/^# (.+)$/gm, '<h1>$1</h1>');
        // Bold
        text = text.replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>');
        // Italic
        text = text.replace(/\\*(.+?)\\*/g, '<em>$1</em>');
        // Strikethrough
        text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');
        // Code
        text = text.replace(/\`([^\`]+)\`/g, '<code>$1</code>');
        // Links
        text = text.replace(/\\[([^\\]]+)\\]\\(([^)]+)\\)/g, '<a href="$2" target="_blank">$1</a>');
        // Line breaks
        text = text.replace(/\\n/g, '<br>');
        return text;
      }
    }

    const markdownRenderer = new MarkdownRenderer();

    // Inicializar gráficos pendientes
    function initCharts() {
      if (window.pendingCharts && window.pendingCharts.length > 0) {
        window.pendingCharts.forEach(chart => {
          try {
            const ctx = document.getElementById(chart.id);
            if (ctx && window.Chart) {
              new Chart(ctx, {
                type: chart.type,
                data: chart.data,
                options: {
                  responsive: true,
                  plugins: {
                    legend: {
                      labels: { color: 'white' }
                    }
                  },
                  scales: {
                    y: {
                      ticks: { color: 'white' },
                      grid: { color: 'rgba(255,255,255,0.1)' }
                    },
                    x: {
                      ticks: { color: 'white' },
                      grid: { color: 'rgba(255,255,255,0.1)' }
                    }
                  }
                }
              });
            }
          } catch (e) {
            console.error('Error inicializando gráfico:', chart.id, e);
          }
        });
        window.pendingCharts = [];
      }
    }

    // MutationObserver para detectar nuevos mensajes
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.classList && node.classList.contains('chat-bubble') && node.classList.contains('ai')) {
            const text = node.textContent;
            node.innerHTML = markdownRenderer.render(text);
            setTimeout(initCharts, 100);
          }
        });
      });
    });

    observer.observe(document.querySelector('.chat-messages'), {
      childList: true,
      subtree: true
    });
  </script>
  <script>
    const chatInput = document.querySelector('.chat-input input');
    const chatButton = document.querySelector('.chat-input button');
    const chatMessages = document.querySelector('.chat-messages');

    // Datos seguros (sin webhooks expuestos)
    const pageId = ${JSON.stringify(String(config.id || ""))};
    const userId = null; // el backend usa al dueño de la página
    const plan = ${JSON.stringify(String(config.plan || ""))};

    console.log('Page ID:', pageId);
    console.log('Plan:', plan);

    if (chatInput && chatButton) {
      chatInput.disabled = false;
      chatButton.disabled = false;

      chatButton.addEventListener('click', sendMessage);
      chatInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendMessage(); });

      async function sendMessage() {
        const message = chatInput.value.trim();
        if (!message) return;

        addMessage(message, 'user');
        chatInput.value = '';
        chatInput.disabled = true;
        chatButton.disabled = true;

        try {
          // Enviar al proxy del backend (seguro - webhooks solo en backend)
          const response = await fetch('/api/myia/chat-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message,
              pageId,
              userId,
              plan
            })
          });

          const data = await response.json();

          if (response.ok && data.success && data.response) {
            addMessage(data.response, 'ai');
          } else if (data.code === 'BOT_SUSPENDED') {
            addMessage('⚠️ ' + data.error, 'ai');
            // Deshabilitar el chat
            chatInput.disabled = true;
            chatButton.disabled = true;
            chatInput.placeholder = 'Bot suspendido - Contacta al soporte';
          } else if (data.code === 'MESSAGE_LIMIT_REACHED') {
            addMessage('⚠️ ' + data.error, 'ai');
            // Deshabilitar el chat
            chatInput.disabled = true;
            chatButton.disabled = true;
            chatInput.placeholder = 'Límite alcanzado - Renueva el próximo mes';
          } else {
            addMessage('Lo siento, hubo un error al procesar tu mensaje. Por favor intenta nuevamente.', 'ai');
          }
        } catch (error) {
          console.error('Error sending message:', error);
          addMessage('Lo siento, no pudimos conectar con el servicio. Por favor intenta nuevamente.', 'ai');
        } finally {
          chatInput.disabled = false;
          chatButton.disabled = false;
          chatInput.focus();
        }
      }

      function addMessage(text, type) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'chat-bubble';
        messageDiv.classList.add(type);
        if (type === "ai") { messageDiv.innerHTML = window.DOMPurify ? DOMPurify.sanitize(marked.parse(text)) : ""; if (!window.DOMPurify) messageDiv.textContent = text; } else { messageDiv.textContent = text; }
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
      }
    }
  </script>
</body>
</html>`;
}

module.exports = { generatePageHTML };
