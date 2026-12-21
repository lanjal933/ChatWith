# Guía de Implementación: Sistema de Aceptación de Términos y Condiciones

## 📋 Resumen

Se ha implementado un sistema completo de aceptación de términos y condiciones que:
1. Muestra un modal al usuario cuando entra a la web por primera vez
2. Requiere que el usuario acepte los términos antes de continuar
3. Guarda la aceptación en Supabase
4. Guarda la aceptación en localStorage para no molestar al usuario recurrentemente
5. Tiene una página dedicada de términos y condiciones

---

## 📁 Archivos Creados/Modificados

### Archivos Nuevos:
1. **`frontend/terminos-condiciones.html`** - Página dedicada de términos y condiciones
2. **`frontend/js/terms-acceptance.js`** - JavaScript para manejar la lógica de aceptación
3. **`backend/migrate_terms_acceptance.sql`** - Migración SQL para crear la tabla en Supabase

### Archivos Modificados:
1. **`frontend/index.html`** - Agregado modal de términos y vinculado al JS
2. **`frontend/css/style.css`** - Agregados estilos para el modal y la página de términos
3. **`backend/routes/myia.js`** - Agregados endpoints para aceptar y verificar términos

---

## 🚀 Pasos de Implementación

### Paso 1: Ejecutar la migración en Supabase

1. **Entra a tu panel de Supabase**
2. **Ve a SQL Editor**
3. **Copia el contenido de** `backend/migrate_terms_acceptance.sql`
4. **Pégalo en el editor SQL**
5. **Haz clic en "Run"** para ejecutar la migración

Esto creará la tabla `terms_acceptances` con:
- `user_id` - ID del usuario
- `accepted_at` - Fecha de aceptación
- `terms_version` - Versión de los términos (2026-10-12)
- `ip_address` - IP desde la que se aceptó
- `user_agent` - Información del navegador

### Paso 2: Subir archivos a Hostinger

Sube estos archivos a tu hosting en `public_html/`:

1. **`frontend/terminos-condiciones.html`** → `public_html/terminos-condiciones.html`
2. **`frontend/js/terms-acceptance.js`** → `public_html/js/terms-acceptance.js`
3. **`frontend/index.html`** → `public_html/index.html` (versión actualizada con modal)
4. **`frontend/css/style.css`** → `public_html/css/style.css` (versión actualizada con estilos)

### Paso 3: Actualizar el backend en Render

Sube los archivos modificados a Render:

1. **`backend/routes/myia.js`** - Contiene los nuevos endpoints

O haz push a GitHub si tienes deploy automático configurado.

---

## 🔧 Cómo Funciona el Sistema

### Flujo del Usuario:

1. **Usuario entra a crysantem.tech**
2. **JavaScript verifica si ya aceptó los términos:**
   - Primero revisa localStorage
   - Si no está en localStorage, consulta Supabase
3. **Si NO aceptó:**
   - Muestra modal con resumen de términos
   - Usuario debe marcar checkbox "He leído y acepto"
   - Botón "Aceptar" se habilita
   - Al hacer clic, se guarda en Supabase y localStorage
   - Modal se cierra
4. **Si YA aceptó:**
   - No muestra nada
   - Usuario navega normalmente

### Endpoints Backend:

#### POST `/api/myia/accept-terms`
Guarda la aceptación de términos en Supabase.

**Body:**
```json
{
  "userId": "uuid-del-usuario",
  "termsVersion": "2026-10-12"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Términos aceptados exitosamente",
  "data": { ... }
}
```

#### GET `/api/myia/check-terms/:userId?version=2026-10-12`
Verifica si el usuario aceptó los términos.

**Response:**
```json
{
  "success": true,
  "accepted": true,
  "data": { ... }
}
```

---

## 🎨 Personalización

### Cambiar la versión de los términos:

1. **En `frontend/js/terms-acceptance.js`:**
   ```javascript
   const TERMS_VERSION = '2026-12-31'; // Cambia a la nueva versión
   ```

2. **En `backend/migrate_terms_acceptance.sql`:**
   - La migración ya está preparada para manejar múltiples versiones
   - Cada versión se guarda en la columna `terms_version`

3. **Cuando actualices los términos:**
   - Cambia `TERMS_VERSION` en el JS
   - Actualiza el contenido de `terminos-condiciones.html`
   - Los usuarios que aceptaron la versión anterior verán el modal nuevamente

### Personalizar el modal:

Edita el HTML en `index.html` (líneas 587-629):
- Cambia el título
- Cambia el subtítulo
- Modifica el resumen de términos
- Cambia el texto del checkbox

### Personalizar los estilos:

Edita el CSS en `style.css` (líneas 2377-2448):
- Cambia colores
- Ajusta tamaños
- Modifica animaciones

---

## 📊 Monitoreo

### Ver aceptaciones en Supabase:

1. **Entra a Supabase**
2. **Ve a Table Editor**
3. **Selecciona la tabla `terms_acceptances`**
4. **Verás todas las aceptaciones con:**
   - Fecha y hora
   - User ID
   - Versión de términos
   - IP address
   - User agent

### Consulta SQL para ver estadísticas:

```sql
-- Total de aceptaciones
SELECT COUNT(*) as total_acceptances FROM terms_acceptances;

-- Aceptaciones por versión
SELECT terms_version, COUNT(*) as count 
FROM terms_acceptances 
GROUP BY terms_version;

-- Aceptaciones por día
SELECT DATE(accepted_at) as date, COUNT(*) as count 
FROM terms_acceptances 
GROUP BY DATE(accepted_at) 
ORDER BY date DESC;
```

---

## ✅ Verificación

### Para verificar que funciona:

1. **Abre crysantem.tech en una ventana de incógnito**
2. **Debería aparecer el modal de términos**
3. **Marca el checkbox y haz clic en "Aceptar"**
4. **El modal debería cerrarse**
5. **Recarga la página**
6. **El modal NO debería aparecer nuevamente**
7. **Verifica en Supabase que se haya creado un registro en `terms_acceptances`**

### Para probar una nueva versión:

1. **Abre la consola del navegador**
2. **Ejecuta:**
   ```javascript
   localStorage.removeItem('crysantem_terms_accepted');
   ```
3. **Recarga la página**
4. **El modal debería aparecer nuevamente**

---

## 🔒 Seguridad

### Medidas implementadas:

1. **IP Address tracking** - Se registra la IP desde la que se aceptó
2. **User Agent tracking** - Se registra el navegador usado
3. **Supabase RLS** - Políticas de seguridad en la tabla
4. **Rate limiting** - Los endpoints están protegidos con rate limiter
5. **UUID generation** - User IDs son UUIDs únicos y anónimos

### Para mejorar seguridad adicional:

1. **Agregar reCAPTCHA** al modal para prevenir bots
2. **Verificar email del usuario** antes de permitir aceptación
3. **Agregar firma digital** a la aceptación

---

## 🐛 Troubleshooting

### El modal no aparece:

**Verifica:**
1. Que `terms-acceptance.js` esté cargado en el HTML
2. Que no haya errores en la consola del navegador
3. Que localStorage no tenga la versión aceptada
4. Que la API URL sea correcta en `config.js`

### Error al guardar en Supabase:

**Verifica:**
1. Que la migración SQL se ejecutó correctamente
2. Que las credenciales de Supabase estén correctas en Render
3. Que los endpoints estén accesibles

### El modal aparece siempre:

**Solución:**
1. Limpia localStorage desde la consola:
   ```javascript
   localStorage.clear();
   ```
2. O solo elimina la clave de términos:
   ```javascript
   localStorage.removeItem('crysantem_terms_accepted');
   ```

---

## 📞 Soporte

Si tienes problemas:
1. Revisa la consola del navegador (F12)
2. Revisa los logs de Render
3. Revisa los logs de Supabase
4. Contacta: consultas@crysantem.tech

---

## 🎉 Listo

Una vez completados los pasos, el sistema de aceptación de términos estará completamente funcional.
