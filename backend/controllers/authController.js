const supabase = require('../config/supabase');
const { generateToken } = require('../middleware/auth');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { checkEmail } = require('../lib/emailPolicy');
const { sendVerificationCode } = require('../services/emailService');
const { registerValidation, loginValidation, emailCodeValidation } = require('../middleware/validator');

// Los códigos de ingreso se guardan cifrados (no se pueden usar leyendo la base).
function hashLoginCode(email, code) {
  return crypto.createHash('sha256').update(`login|${String(email).toLowerCase()}|${code}|${process.env.JWT_SECRET || ''}`).digest('hex');
}

// Asegurar que el usuario exista en myia_users
// NOTA: refresh_token se maneja en user_google_tokens, no en myia_users
const ensureMyiaUser = async (userId, email, googleId = null, scopes = ['email', 'profile']) => {
  try {
    const { data: existingMyiaUser } = await supabase
      .from('myia_users')
      .select('id')
      .eq('id', userId)
      .single();

    if (!existingMyiaUser) {
      await supabase.from('myia_users').insert({
        id: userId,
        email: email,
        google_id: googleId,
        scopes: scopes
      });
    }
  } catch (error) {
    console.error('Error ensuring myia_user:', error);
  }
};

const register = async (req, res) => {
  try {
    const { name: rawName, email: rawEmail, password } = req.body || {};
    const name = String(rawName || '').trim().slice(0, 80);
    if (name.length < 2) return res.status(400).json({ error: 'Ingresá tu nombre.', code: 'INVALID_NAME' });
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
      return res.status(400).json({ error: 'La contraseña tiene que tener al menos 8 caracteres.', code: 'WEAK_PASSWORD' });
    }
    const check = await checkEmail(rawEmail);
    if (!check.ok) return res.status(400).json({ error: check.message, code: check.code });
    const email = check.email;

    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (existingUser) {
      return res.status(400).json({ error: 'El email ya está registrado' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { data: newUser, error } = await supabase
      .from('users')
      .insert([
        {
          name,
          email,
          password_hash: passwordHash,
          auth_provider: 'email',
          email_verified: false,
        },
      ])
      .select()
      .single();

    if (error) {
      console.error('Error en registro:', error);
      return res.status(500).json({ error: 'Error al registrar usuario' });
    }

    // Inicializar límites de mensajes en user_message_limits
    const now = new Date();
    await supabase.from('user_message_limits').insert([
      {
        email: email,
        monthly_message_limit: 50000,
        messages_used: 0,
        current_month: now.getMonth() + 1,
        current_year: now.getFullYear(),
        is_blocked: false,
      },
    ]);

    // Asegurar que el usuario exista en myia_users
    await ensureMyiaUser(newUser.id, email);

    const token = generateToken(newUser);

    res.status(201).json({
      message: 'Usuario registrado exitosamente',
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
      },
      token,
    });
  } catch (error) {
    console.error('Error en registro:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
};

const login = async (req, res) => {
  try {
    const rawEmail = String((req.body && req.body.email) || '').trim();
    const password = req.body && req.body.password;
    if (!rawEmail || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Ingresá tu email y tu contraseña.' });
    }
    const INVALID = { error: 'Email o contraseña incorrectos. Si entraste con Google o con código, usá esa opción.' };

    // Los emails nuevos se guardan en minúscula; las cuentas viejas pueden tener mayúsculas.
    let { data: user } = await supabase.from('users').select('*').eq('email', rawEmail.toLowerCase()).maybeSingle();
    if (!user && rawEmail !== rawEmail.toLowerCase()) {
      ({ data: user } = await supabase.from('users').select('*').eq('email', rawEmail).maybeSingle());
    }
    // Mismo mensaje si no existe o si no tiene contraseña: no se revela qué cuentas existen.
    if (!user || !user.password_hash) {
      return res.status(401).json(INVALID);
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json(INVALID);
    }

    // Asegurar que el usuario exista en myia_users
    await ensureMyiaUser(user.id, user.email);

    const token = generateToken(user);

    res.json({
      message: 'Login exitoso',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token,
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
};

// Orígenes a los que el login con Google puede volver (con el token en la URL).
function isAllowedRedirect(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return false;
    const config = require('../config/config');
    const allowed = new Set([config.appUrl, ...(config.cors.allowedOrigins || [])]
      .filter(Boolean)
      .map((o) => { try { return new URL(o).origin; } catch { return null; } })
      .filter(Boolean));
    return allowed.has(u.origin);
  } catch {
    return false;
  }
}

const googleAuth = async (req, res) => {
  try {
    const { code, state } = req.query;

    console.log('[auth] Google callback:', code ? 'con código' : 'sin código', req.query.error ? `(${req.query.error})` : '');

    // El state trae la URL de vuelta (o un plan, en el flujo viejo).
    let redirectUrl = null;
    let plan = null;

    if (state) {
      let decoded = state;
      try { decoded = decodeURIComponent(state); } catch (e) { /* state no codificado */ }
      // Solo se vuelve a un origen propio: si no, alguien podría robar el token con un link armado.
      if (isAllowedRedirect(decoded)) redirectUrl = decoded;
      else if (['responde', 'asiste', 'automatiza', 'intelligence'].includes(decoded)) plan = decoded;
      else console.warn('[auth] redirectUrl rechazado (origen no permitido)');
    }

    // El usuario canceló o no dio permisos: vuelve a donde estaba con un aviso, no a una pantalla de error.
    if (!code) {
      const cfg = require('../config/config');
      const back = redirectUrl || `${cfg.appUrl}/ingresar.html`;
      return res.redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(req.query.error || 'cancelled')}`);
    }

    const axios = require('axios');
    const config = require('../config/config');

    // Solicitar refresh token explícitamente
    const tokenResponse = await axios.post('https://oauth2.googleapis.com/token', {
      code,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      redirect_uri: config.google.redirectUri,
      grant_type: 'authorization_code',
      access_type: 'offline', // Importante para obtener refresh token
      prompt: 'consent', // Forzar consentimiento para obtener refresh token
    });

    const { access_token, refresh_token, expires_in } = tokenResponse.data;

    if (!refresh_token) {
      console.warn('No se obtuvo refresh token de Google. Esto puede ocurrir si el usuario ya autorizó previamente sin offline access.');
    }

    const userInfoResponse = await axios.get('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${access_token}` },
    });

    const { id: googleId, email, name, picture } = userInfoResponse.data;

    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .single();

    let user;
    let userScopes = ['email', 'profile']; // Scopes por defecto

    if (existingUser) {
      // Permitir Google OAuth si el email coincide, independientemente del auth_provider
      // Esto permite vincular Google a cuentas existentes
      
      const tokenData = {
        user_id: existingUser.id,
        access_token: access_token,
        email: email,
        email_verified: true,
        verified_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
      };

      // Solo actualizar refresh_token si se obtuvo uno nuevo
      if (refresh_token) {
        tokenData.refresh_token = refresh_token;
      }

      await supabase
        .from('user_google_tokens')
        .upsert(tokenData);

      // Actualizar auth_provider si no era google
      if (existingUser.auth_provider !== 'google') {
        await supabase
          .from('users')
          .update({ auth_provider: 'google', avatar_url: picture || existingUser.avatar_url })
          .eq('id', existingUser.id);
      }

      user = existingUser;
    } else {
      console.log('[auth] Creando usuario nuevo con Google');

      const { data: newUser, error: insertError } = await supabase
        .from('users')
        .insert([
          {
            name,
            email,
            auth_provider: 'google',
            email_verified: true,
            avatar_url: picture,
          },
        ])
        .select()
        .single();

      if (!insertError) console.log('[auth] Usuario creado');

      if (insertError || !newUser) {
        console.error('Error al crear usuario:', insertError && insertError.message);
        // Sin detalles internos: el usuario vuelve al ingreso con un aviso.
        throw new Error('no se pudo crear el usuario');
      }

      const tokenData = {
        user_id: newUser.id,
        access_token: access_token,
        email: email,
        email_verified: true,
        verified_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
      };

      if (refresh_token) {
        tokenData.refresh_token = refresh_token;
      }

      await supabase.from('user_google_tokens').insert([tokenData]);

      // Inicializar límites de mensajes
      const now = new Date();
      await supabase.from('user_message_limits').insert([
        {
          email: email,
          monthly_message_limit: 50000,
          messages_used: 0,
          current_month: now.getMonth() + 1,
          current_year: now.getFullYear(),
          is_blocked: false,
        },
      ]);

      // Asegurar que el usuario exista en myia_users (sin refresh_token duplicado)
      await ensureMyiaUser(newUser.id, email, googleId, userScopes);

      user = newUser;
    }

    const token = generateToken(user, { verified: userInfoResponse.data.verified_email !== false });

    // Si viene de Hablaris con un plan en el state, guardarlo y redirigir con el plan en la URL
    if (plan) {
      // Definir scopes según el plan
      const planScopes = {
        responde: ['email', 'profile'],
        asiste: ['email', 'profile', 'https://www.googleapis.com/auth/drive.file'],
        automatiza: ['email', 'profile', 'https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/calendar'],
        intelligence: ['email', 'profile', 'https://www.googleapis.com/auth/calendar', 'https://www.googleapis.com/auth/drive.file']
      };
      
      userScopes = planScopes[plan] || ['email', 'profile'];
      
      // Actualizar myia_users con los scopes del plan (refresh_token en user_google_tokens)
      await supabase.from('myia_users').upsert({
        id: user.id,
        email: email,
        google_id: googleId,
        scopes: userScopes,
        selected_plan: plan,
        updated_at: new Date().toISOString()
      });
      
      // Redirigir directamente al resumen después de OAuth (o a la URL de procedencia si existe)
      const separator = redirectUrl && redirectUrl.includes('?') ? '&' : '?';
      const targetUrl = redirectUrl || `${config.appUrl}/myia-summary.html?token=${token}&plan=${plan}&google_connected=true`;
      // No loguear targetUrl: lleva el token de sesión.
      console.log('[auth] Google OK, redirigiendo (con plan)');
      
      res.redirect(targetUrl);
    } else {
      // Redirección normal - usar redirectUrl si existe, si no ir a index.html
      // Asegurar que el token se agregue a la URL para que el frontend lo detecte
      const separator = redirectUrl && redirectUrl.includes('?') ? '&' : '?';
      const targetUrl = (redirectUrl || `${config.appUrl}/index.html`) + `${separator}token=${token}`;
      
      // Guardar scopes básicos (refresh_token en user_google_tokens)
      await supabase.from('myia_users').upsert({
        id: user.id,
        email: email,
        google_id: googleId,
        scopes: userScopes,
        updated_at: new Date().toISOString()
      });
      
      // No loguear targetUrl: lleva el token de sesión.
      console.log('[auth] Google OK, redirigiendo');
      
      res.redirect(targetUrl);
    }
  } catch (error) {
    console.error('Error en Google Auth:', error);
    const config = require('../config/config');
    // Volver a la pantalla de origen (si es nuestra) para no perder el progreso.
    let back = `${config.appUrl}/ingresar.html`;
    try {
      const s = decodeURIComponent(String(req.query.state || ''));
      if (isAllowedRedirect(s)) back = s;
    } catch (e) { /* state inválido */ }
    res.redirect(`${back}${back.includes('?') ? '&' : '?'}error=auth_failed`);
  }
};

const getProfile = async (req, res) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('id, name, email, auth_provider, email_verified, avatar_url, created_at')
      .eq('id', req.user.id)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({ user });
  } catch (error) {
    console.error('Error al obtener perfil:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
};

const requestEmailCode = async (req, res) => {
  try {
    const check = await checkEmail(req.body && req.body.email);
    if (!check.ok) return res.status(400).json({ error: check.message, code: check.code });
    const email = check.email;

    // Como mucho 5 códigos por hora por email (además del límite por IP).
    const hourAgo = new Date(Date.now() - 3600e3).toISOString();
    const { data: recent } = await supabase.from('email_verification_codes').select('id').eq('email', email).gte('created_at', hourAgo);
    if ((recent || []).length >= 5) {
      return res.status(429).json({ error: 'Pediste muchos códigos seguidos. Probá de nuevo en una hora.', code: 'TOO_MANY_CODES' });
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    // Un solo código vivo por email: los anteriores dejan de servir.
    await supabase.from('email_verification_codes').update({ used: true, updated_at: new Date().toISOString() }).eq('email', email).eq('used', false);
    // Se guarda cifrado: si alguien lee la tabla, no puede usar los códigos.
    const { error: insErr } = await supabase
      .from('email_verification_codes')
      .insert([{ email, code: hashLoginCode(email, code), expires_at: expiresAt.toISOString(), used: false }]);
    if (insErr) {
      console.error('[auth] guardar código:', insErr.message);
      return res.status(500).json({ error: 'No pudimos generar el código. Probá de nuevo.' });
    }

    const emailResult = await sendVerificationCode(email, code);

    if (!emailResult.success) {
      console.error('Error al enviar email:', emailResult.error);
      return res.status(500).json({ error: 'Error al enviar email de verificación' });
    }

    res.json({
      message: 'Código enviado exitosamente',
      expiresIn: 600,
    });
  } catch (error) {
    console.error('Error al solicitar código:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
};

const verifyEmailCode = async (req, res) => {
  try {
    const email = String((req.body && req.body.email) || '').trim().toLowerCase();
    const code = String((req.body && req.body.code) || '').trim();

    if (!email || !code) {
      return res.status(400).json({ error: 'Email y código son requeridos' });
    }

    // El código vivo más reciente del email; se compara cifrado y con tope de 5 intentos.
    const { data: rows } = await supabase
      .from('email_verification_codes')
      .select('*')
      .eq('email', email)
      .eq('used', false)
      .gte('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1);
    const verificationCode = rows && rows[0];
    if (!verificationCode) {
      return res.status(400).json({ error: 'Código inválido o expirado', code: 'CODE_INVALID' });
    }
    const attempts = Number(verificationCode.attempts) || 0;
    const expected = Buffer.from(String(verificationCode.code));
    const given = Buffer.from(hashLoginCode(email, code));
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
      const tooMany = attempts + 1 >= 5;
      await supabase.from('email_verification_codes')
        .update({ attempts: attempts + 1, ...(tooMany ? { used: true } : {}), updated_at: new Date().toISOString() })
        .eq('id', verificationCode.id);
      return res.status(tooMany ? 429 : 400).json(tooMany
        ? { error: 'Demasiados intentos. Pedí un código nuevo.', code: 'TOO_MANY_ATTEMPTS' }
        : { error: 'Código inválido o expirado', code: 'CODE_INVALID' });
    }

    await supabase
      .from('email_verification_codes')
      .update({ used: true, updated_at: new Date().toISOString() })
      .eq('id', verificationCode.id);

    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .single();

    let user;
    if (existingUser) {
      // Permitir login por email independientemente del auth_provider
      user = existingUser;
    } else {
      const { data: newUser, error: insertError } = await supabase
        .from('users')
        .insert([
          {
            email,
            auth_provider: 'email',
            email_verified: true,
            name: email.split('@')[0],
          },
        ])
        .select()
        .single();

      if (insertError || !newUser) {
        console.error('Error al crear usuario:', insertError);
        return res.status(500).json({ error: 'Error al crear usuario' });
      }

      const now = new Date();
      await supabase.from('user_message_limits').insert([
        {
          email: email,
          monthly_message_limit: 50000,
          messages_used: 0,
          current_month: now.getMonth() + 1,
          current_year: now.getFullYear(),
          is_blocked: false,
        },
      ]);

      // Asegurar que el usuario exista en myia_users
      await ensureMyiaUser(newUser.id, email);

      user = newUser;
    }

    const token = generateToken(user, { verified: true });

    res.json({
      message: 'Login exitoso',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token,
    });
  } catch (error) {
    console.error('Error al verificar código:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
};

const refreshGoogleToken = async (req, res) => {
  try {
    const { user_id } = req.user;

    const { data: tokenData, error } = await supabase
      .from('user_google_tokens')
      .select('*')
      .eq('user_id', user_id)
      .single();

    if (error || !tokenData) {
      return res.status(404).json({ error: 'No se encontraron tokens de Google para este usuario' });
    }

    if (!tokenData.refresh_token) {
      return res.status(400).json({ error: 'No hay refresh token disponible. El usuario debe volver a autenticarse con Google con offline access.' });
    }

    const axios = require('axios');
    const config = require('../config/config');

    const tokenResponse = await axios.post('https://oauth2.googleapis.com/token', {
      refresh_token: tokenData.refresh_token,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      grant_type: 'refresh_token',
    });

    const { access_token, expires_in } = tokenResponse.data;

    // Actualizar el access token en la base de datos
    await supabase
      .from('user_google_tokens')
      .update({
        access_token: access_token,
        expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user_id);

    res.json({
      message: 'Token refrescado exitosamente',
      access_token,
      expires_in,
    });
  } catch (error) {
    console.error('Error al refrescar token:', error);
    res.status(500).json({ error: 'Error al refrescar token' });
  }
};

module.exports = { register, login, googleAuth, getProfile, requestEmailCode, verifyEmailCode, refreshGoogleToken, isAllowedRedirect };
