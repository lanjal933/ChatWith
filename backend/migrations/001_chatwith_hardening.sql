-- =====================================================================
-- ChatWith · Migración 001: endurecimiento (PLAN_CHATWITH.md S2/S3)
-- Ejecutar UNA vez en Supabase → SQL Editor. Es idempotente (se puede repetir).
-- Requiere que ya existan las tablas de las migraciones anteriores.
-- =====================================================================

-- 1) Columnas que el backend nuevo usa (no falla si ya existen) ---------
ALTER TABLE myia_page_config
  ADD COLUMN IF NOT EXISTS payment_plan              TEXT,
  ADD COLUMN IF NOT EXISTS payment_method            TEXT,
  ADD COLUMN IF NOT EXISTS payment_status            TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_id                TEXT,
  ADD COLUMN IF NOT EXISTS payment_date              TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS subscription_id           TEXT,
  ADD COLUMN IF NOT EXISTS subscription_status       TEXT,
  ADD COLUMN IF NOT EXISTS billing_type              TEXT DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS messages_limit            INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS minimum_months            INTEGER DEFAULT 3,
  ADD COLUMN IF NOT EXISTS messages_used_this_month  INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_month             INTEGER,
  ADD COLUMN IF NOT EXISTS current_year              INTEGER,
  ADD COLUMN IF NOT EXISTS last_message_count_reset  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS google_connected          BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS page_name                 TEXT,
  ADD COLUMN IF NOT EXISTS affiliate_click_id        TEXT,
  -- Diseño que el builder y la página renderizada usan
  ADD COLUMN IF NOT EXISTS logo_url                  TEXT,
  ADD COLUMN IF NOT EXISTS logo_size                 INTEGER,
  ADD COLUMN IF NOT EXISTS font_family               TEXT,
  ADD COLUMN IF NOT EXISTS title_font                TEXT,
  ADD COLUMN IF NOT EXISTS chat_box_design           TEXT,
  ADD COLUMN IF NOT EXISTS chat_box_color            TEXT,
  ADD COLUMN IF NOT EXISTS border_radius             TEXT,
  ADD COLUMN IF NOT EXISTS header_theme              TEXT,
  ADD COLUMN IF NOT EXISTS header_color              TEXT,
  ADD COLUMN IF NOT EXISTS header_title_size         TEXT,
  ADD COLUMN IF NOT EXISTS glow_color                TEXT,
  ADD COLUMN IF NOT EXISTS page_design               TEXT,
  ADD COLUMN IF NOT EXISTS social_links              JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS show_footer               BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS business_context          TEXT,
  ADD COLUMN IF NOT EXISTS gradient_start            TEXT,
  ADD COLUMN IF NOT EXISTS gradient_end              TEXT,
  ADD COLUMN IF NOT EXISTS gmail_frequency           TEXT,
  ADD COLUMN IF NOT EXISTS gmail_content             TEXT;

-- 1b) Tablas de estadísticas (antes en migrate_page_stats.sql; nunca se habían creado)
CREATE TABLE IF NOT EXISTS myia_page_stats (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  page_id UUID NOT NULL REFERENCES myia_page_config(id) ON DELETE CASCADE,
  total_messages INTEGER DEFAULT 0,
  unique_users INTEGER DEFAULT 0,
  total_tokens_used INTEGER DEFAULT 0,
  avg_response_time DECIMAL(10, 2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  stats_date DATE DEFAULT CURRENT_DATE
);
CREATE TABLE IF NOT EXISTS myia_message_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  page_id UUID NOT NULL REFERENCES myia_page_config(id) ON DELETE CASCADE,
  user_id TEXT,
  message_type TEXT CHECK (message_type IN ('user', 'ai')),
  message_text TEXT,
  tokens_used INTEGER DEFAULT 0,
  response_time_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS myia_user_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  page_id UUID NOT NULL REFERENCES myia_page_config(id) ON DELETE CASCADE,
  session_id TEXT UNIQUE NOT NULL,
  first_message_at TIMESTAMPTZ DEFAULT NOW(),
  last_message_at TIMESTAMPTZ DEFAULT NOW(),
  message_count INTEGER DEFAULT 0,
  user_agent TEXT,
  referrer TEXT
);
CREATE INDEX IF NOT EXISTS idx_page_stats_page_date    ON myia_page_stats(page_id, stats_date);
CREATE INDEX IF NOT EXISTS idx_message_logs_page_id    ON myia_message_logs(page_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_page_id   ON myia_user_sessions(page_id);

-- Las páginas nuevas nacen inactivas: solo el webhook de Mercado Pago las activa.
ALTER TABLE myia_page_config ALTER COLUMN is_active SET DEFAULT false;

-- 2) Unificar plan / payment_plan (M4) --------------------------------
-- payment_plan es la fuente de verdad; "plan" queda como copia para compatibilidad.
UPDATE myia_page_config
   SET payment_plan = plan
 WHERE payment_plan IS NULL AND plan IN ('responde', 'asiste', 'automatiza', 'intelligence');
UPDATE myia_page_config
   SET plan = payment_plan
 WHERE payment_plan IS NOT NULL AND plan IS DISTINCT FROM payment_plan;

-- Límites según plan para páginas que quedaron sin límite.
UPDATE myia_page_config SET messages_limit = CASE payment_plan
    WHEN 'responde' THEN 1000 WHEN 'asiste' THEN 2500
    WHEN 'automatiza' THEN 5000 WHEN 'intelligence' THEN 10000 ELSE messages_limit END
 WHERE COALESCE(messages_limit, 0) = 0 AND payment_plan IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_myia_page_config_user_id         ON myia_page_config(user_id);
CREATE INDEX IF NOT EXISTS idx_myia_page_config_subscription_id ON myia_page_config(subscription_id);
CREATE INDEX IF NOT EXISTS idx_myia_page_config_is_active       ON myia_page_config(is_active);

-- 3) Contador atómico de mensajes (M2) --------------------------------
-- Resetea el contador si cambió el mes, verifica el límite e incrementa en UNA sentencia.
CREATE OR REPLACE FUNCTION consume_page_message(p_page_id UUID)
RETURNS TABLE(allowed BOOLEAN, used INTEGER, msg_limit INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_month INTEGER := EXTRACT(MONTH FROM (now() AT TIME ZONE 'America/Argentina/Buenos_Aires'))::INTEGER;
  v_year  INTEGER := EXTRACT(YEAR  FROM (now() AT TIME ZONE 'America/Argentina/Buenos_Aires'))::INTEGER;
  v_used  INTEGER;
  v_limit INTEGER;
BEGIN
  UPDATE myia_page_config p
     SET messages_used_this_month = CASE
           WHEN p.current_month = v_month AND p.current_year = v_year THEN COALESCE(p.messages_used_this_month, 0) + 1
           ELSE 1 END,
         last_message_count_reset = CASE
           WHEN p.current_month = v_month AND p.current_year = v_year THEN p.last_message_count_reset
           ELSE now() END,
         current_month = v_month,
         current_year  = v_year
   WHERE p.id = p_page_id
     AND (
       COALESCE(p.messages_limit, 0) = 0
       OR NOT (p.current_month = v_month AND p.current_year = v_year)
       OR COALESCE(p.messages_used_this_month, 0) < p.messages_limit
     )
  RETURNING p.messages_used_this_month, COALESCE(p.messages_limit, 0) INTO v_used, v_limit;

  IF FOUND THEN
    RETURN QUERY SELECT TRUE, v_used, v_limit;
  ELSE
    SELECT COALESCE(c.messages_used_this_month, 0), COALESCE(c.messages_limit, 0)
      INTO v_used, v_limit FROM myia_page_config c WHERE c.id = p_page_id;
    RETURN QUERY SELECT FALSE, COALESCE(v_used, 0), COALESCE(v_limit, 0);
  END IF;
END;
$$;

-- Devuelve el mensaje si n8n falló (no se cobra un mensaje sin respuesta).
CREATE OR REPLACE FUNCTION refund_page_message(p_page_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE myia_page_config
     SET messages_used_this_month = GREATEST(COALESCE(messages_used_this_month, 0) - 1, 0)
   WHERE id = p_page_id;
$$;

-- Solo el backend (service_role) puede llamarlas.
REVOKE ALL ON FUNCTION consume_page_message(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION refund_page_message(UUID)  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION consume_page_message(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION refund_page_message(UUID)  TO service_role;

-- 4) RLS como defensa en profundidad (S3.5) ---------------------------
-- El backend usa la service_role (ignora RLS). Sin políticas, la anon key no puede leer
-- ni escribir nada: si alguna vez se filtra, no sirve para acceder a los datos.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'user_google_tokens', 'user_message_limits', 'myia_users', 'myia_page_config',
                           'myia_coworkers', 'myia_page_stats', 'myia_message_logs', 'myia_user_sessions', 'terms_acceptances']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    END IF;
  END LOOP;
END $$;

-- 5) Coworkers: emails en minúscula (el backend compara en minúscula) --
UPDATE myia_coworkers SET email = lower(email) WHERE email <> lower(email);
