-- =====================================================================
-- ChatWith · Migración 006: endurecimiento (auditoría de seguridad)
--  1) Códigos de ingreso: tope de intentos (se guardan cifrados desde el servidor).
--  2) Tope global diario también para Paula.
--  3) Funciones viejas: nadie sin servicio puede ejecutarlas y con search_path fijo.
-- Es idempotente: se puede correr más de una vez.
-- =====================================================================

-- 1) Intentos por código de ingreso
ALTER TABLE email_verification_codes ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
-- Los códigos viejos se guardaban en texto plano: quedan anulados.
UPDATE email_verification_codes SET used = TRUE WHERE used = FALSE;
CREATE INDEX IF NOT EXISTS idx_email_codes_email_created ON email_verification_codes (email, created_at DESC);

-- 2) Un lugar del tope global diario (para usos de IA sin asistente, como Paula)
CREATE OR REPLACE FUNCTION take_global_ai_slot(p_cap INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_day DATE := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::DATE;
BEGIN
  IF COALESCE(p_cap, 0) <= 0 THEN RETURN TRUE; END IF;
  INSERT INTO ai_usage_daily AS u (day, messages) VALUES (v_day, 1)
  ON CONFLICT (day) DO UPDATE SET messages = u.messages + 1 WHERE u.messages < p_cap;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION take_global_ai_slot(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION take_global_ai_slot(INTEGER) TO service_role;

-- 3) Funciones heredadas: sin ejecución pública y con search_path fijo
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.handle_oauth_tokens()',
    'public.check_and_update_token_usage(uuid, text, integer)',
    'public.get_user_token_status(uuid)',
    'public.reset_monthly_token_counters()',
    'public.cleanup_expired_codes()',
    'public.create_user_token_limit()',
    'public.update_myia_updated_at()',
    'public.update_terms_acceptances_updated_at()',
    'public.update_updated_at_column()'
  ] LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public', f);
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    END IF;
  END LOOP;
END $$;
