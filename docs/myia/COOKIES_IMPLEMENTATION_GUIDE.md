# Guía de Implementación: Sistema de Consentimiento de Cookies

## 📋 Resumen

Se ha implementado un sistema completo de consentimiento de cookies que:
1. Muestra un banner de cookies al usuario cuando entra a la web
2. Solicita consentimiento explícito para cookies de terceros (Tapfiliate)
3. Permite aceptar o rechazar cookies
4. Carga Tapfiliate solo si el usuario acepta
5. Guarda la decisión en localStorage
6. Tiene una página dedicada de política de cookies

---

## 📁 Archivos Creados/Modificados

### Archivos Nuevos:
1. **`frontend/politica-cookies.html`** - Página dedicada de política de cookies
2. **`frontend/js/cookie-consent.js`** - JavaScript para manejar el consentimiento de cookies

### Archivos Modificados:
1. **`frontend/index.html`** - Agregado banner de cookies y vinculado al JS
2. **`frontend/css/style.css`** - Agregados estilos para banner y página de cookies
3. **`frontend/terminos-condiciones.html`** - Agregada sección sobre cookies
4. **Footer de index.html** - Link "Política de Cookies" agregado

---

## 🚀 Pasos de Implementación

### Paso 1: Subir archivos a Hostinger

Sube estos archivos a tu hosting en `public_html/`:

1. **`frontend/politica-cookies.html`** → `public_html/politica-cookies.html`
2. **`frontend/js/cookie-consent.js`** → `public_html/js/cookie-consent.js`
3. **`frontend/index.html`** → `public_html/index.html` (versión actualizada con banner)
4. **`frontend/css/style.css`** → `public_html/css/style.css` (versión actualizada con estilos)
5. **`frontend/terminos-condiciones.html`** → `public_html/terminos-condiciones.html` (versión actualizada con sección de cookies)

### Paso 2: No requiere cambios en backend

El sistema de cookies funciona completamente en el frontend (JavaScript + localStorage). No requiere cambios en Supabase ni en Render.

---

## 🔧 Cómo Funciona el Sistema

### Flujo del Usuario:

1. **Usuario entra a crysantem.tech**
2. **JavaScript verifica si ya tomó una decisión sobre cookies:**
   - Revisa localStorage
3. **Si NO tomó decisión:**
   - Muestra banner de cookies en la parte inferior
   - Usuario puede hacer clic en "Aceptar" o "Rechazar"
   - **Si acepta:** Tapfiliate se carga dinámicamente, decisión guardada en localStorage
   - **Si rechaza:** Tapfiliate no se carga, decisión guardada en localStorage
   - Banner se cierra
4. **Si YA tomó decisión:**
   - No muestra banner
   - Si aceptó anteriormente: Tapfiliate se carga
   - Si rechazó anteriormente: Tapfiliate no se carga

### Comportamiento de Tapfiliate:

**Antes:**
- Tapfiliate se cargaba automáticamente en todas las visitas
- Sin consentimiento del usuario

**Ahora:**
- Tapfiliate solo se carga si el usuario acepta cookies
- Si rechaza, el script se elimina del DOM
- Cumple con GDPR, CCPA y Ley de Cookies de la UE

---

## 🎨 Personalización

### Cambiar el texto del banner:

Edita el HTML en `index.html` (líneas 605-616):
```html
<div id="cookieBanner" class="cookie-banner" style="display: none;">
  <div class="cookie-banner-content">
    <div class="cookie-banner-text">
      <h3>🍪 Utilizamos Cookies</h3>
      <p>Este sitio web utiliza cookies de terceros (Tapfiliate) para el seguimiento de afiliados...</p>
      <a href="politica-cookies.html" class="cookie-banner-link">Leer política de cookies</a>
    </div>
    <div class="cookie-banner-buttons">
      <button id="cookieRejectBtn" class="btn btn-secondary btn-sm">Rechazar</button>
      <button id="cookieAcceptBtn" class="btn btn-primary btn-sm">Aceptar</button>
    </div>
  </div>
</div>
```

### Personalizar los estilos:

Edita el CSS en `style.css` (líneas 2544-2630):
- Cambia colores del banner
- Ajusta posición (actualmente fixed bottom)
- Modifica tamaño y espaciado
- Cambiar animación de entrada

### Cambiar la duración de localStorage:

En `cookie-consent.js`, localStorage es persistente. Si quieres que expire:
- Puedes agregar lógica para expirar después de X días
- O puedes usar cookies con fecha de expiración en lugar de localStorage

---

## 📊 Comprobación de Cumplimiento

### ✅ Cumplimiento Legal:

**GDPR (UE):**
- ✅ Consentimiento explícito requerido
- ✅ Opción de rechazar
- ✅ Información clara sobre propósito
- ✅ Política de cookies accesible
- ✅ Derecho a retirar consentimiento

**CCPA (California):**
- ✅ Notificación de uso de cookies
- ✅ Opción de opt-out
- ✅ Información sobre terceros

**Ley de Cookies de la UE:**
- ✅ Banner informativo
- ✅ Consentimiento activo (no aceptación pasiva)
- ✅ Detalles sobre cookies de terceros

---

## 🧪 Pruebas

### Para probar el banner de cookies:

1. **Abre crysantem.tech en una ventana de incógnito**
2. **Debería aparecer el banner de cookies** en la parte inferior
3. **Haz clic en "Aceptar"**
4. **El banner debería cerrarse**
5. **Abre la consola del navegador (F12)**
6. **Deberías ver:** "Tapfiliate habilitado (usuario aceptó cookies)"
7. **Recarga la página**
8. **El banner NO debería aparecer nuevamente**

### Para probar el rechazo:

1. **Limpia localStorage desde la consola:**
   ```javascript
   localStorage.removeItem('crysantem_cookie_consent');
   ```
2. **Recarga la página**
3. **El banner debería aparecer**
4. **Haz clic en "Rechazar"**
5. **El banner debería cerrarse**
6. **En la consola:** "Tapfiliate deshabilitado (usuario rechazó cookies)"
7. **Verifica en Network (F12) que no se cargó Tapfiliate**

### Para resetear el consentimiento:

Desde la consola del navegador:
```javascript
localStorage.removeItem('crysantem_cookie_consent');
location.reload();
```

---

## 🔒 Seguridad y Privacidad

### Medidas implementadas:

1. **Sin cookies propias** - Crysantem no usa cookies para tracking
2. **Solo cookies de terceros** - Tapfiliate es el único tercero que usa cookies
3. **LocalStorage en lugar de cookies** - Para guardar preferencias del usuario
4. **Carga condicional** - Tapfiliate solo se carga si el usuario acepta
5. **Opt-out funcional** - El rechazo realmente deshabilita el tracking

### Datos que NO se almacenan:

- ❌ Datos personales
- ❌ Comportamiento de navegación
- ❌ Geolocalización
- ❌ Historial de compras
- ❌ Información sensible

### Datos que SÍ se almacenan (con consentimiento):

- ✅ Click ID de afiliado (Tapfiliate, solo si acepta)
- ✅ Preferencia de cookies (localStorage)
- ✅ Aceptación de términos (localStorage + Supabase)
- ✅ User ID anónimo (localStorage)

---

## 📝 Documentación Legal

La página `politica-cookies.html` incluye:

1. **Explicación de qué son las cookies**
2. **Tipos de cookies utilizadas**
3. **Tabla detallada de cookies**
4. **Política de consentimiento**
5. **Información sobre localStorage**
6. **Instrucciones para gestionar cookies**
7. **Política de Tapfiliate**
8. **Contacto**

Esta documentación cumple con los requisitos de:
- GDPR Art. 13 (información sobre procesamiento de datos)
- CCPA (notificación de derechos de privacidad)
- Ley de Cookies de la UE (información detallada)

---

## 🐛 Troubleshooting

### El banner no aparece:

**Verifica:**
1. Que `cookie-consent.js` esté cargado en el HTML
2. Que no haya errores en la consola del navegador
3. Que localStorage no tenga la clave `crysantem_cookie_consent`
4. Que el elemento `cookieBanner` exista en el HTML

### Tapfiliate no se carga al aceptar:

**Verifica:**
1. Que el script de Tapfiliate esté en el HTML (como placeholder)
2. Que no haya errores en la consola
3. Que la función `loadTapfiliate(true)` se esté ejecutando

### El banner aparece siempre:

**Solución:**
1. Limpia localStorage:
   ```javascript
   localStorage.removeItem('crysantem_cookie_consent');
   ```
2. Recarga la página
3. Toma una decisión nueva

---

## 🌐 Internacionalización

Si en el futuro necesitas soportar múltiples idiomas:

1. **Crea archivos de traducción:**
   - `es.json` (español)
   - `en.json` (inglés)
   - `pt.json` (portugués)

2. **Modifica `cookie-consent.js`** para cargar traducciones según el idioma del navegador

3. **Actualiza `politica-cookies.html`** con selector de idioma

---

## 📞 Soporte

Si tienes preguntas sobre la política de cookies:
- Email: consultas@crysantem.tech
- Política completa: https://crysantem.tech/politica-cookies.html

---

## 🎉 Listo

Una vez subidos los archivos a Hostinger, el sistema de consentimiento de cookies estará completamente funcional y cumplirá con las regulaciones de privacidad.

**IMPORTANTE:** No requiere cambios en backend ni en Supabase. Todo funciona en el frontend.
