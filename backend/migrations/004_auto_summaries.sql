-- =====================================================================
-- ChatWith · Migración 004: resúmenes automáticos por email (Auto Gmails)
-- Los envía ChatWith (Brevo) al dueño del asistente: no se usa el Gmail del usuario,
-- así la app de Google no pide el permiso restringido gmail.send.
-- Es idempotente: se puede correr más de una vez.
-- =====================================================================

ALTER TABLE myia_page_config ADD COLUMN IF NOT EXISTS summary_frequency TEXT NOT NULL DEFAULT 'weekly';
DO $$ BEGIN
  ALTER TABLE myia_page_config ADD CONSTRAINT myia_page_config_summary_frequency_check
    CHECK (summary_frequency IN ('off', 'daily', 'weekly'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- A dónde se manda (vacío = email de la cuenta del dueño).
ALTER TABLE myia_page_config ADD COLUMN IF NOT EXISTS summary_email TEXT;
-- Último envío. Arranca en "ahora" para que el primer resumen llegue después de un período completo.
ALTER TABLE myia_page_config ADD COLUMN IF NOT EXISTS summary_last_sent_at TIMESTAMPTZ DEFAULT now();
UPDATE myia_page_config SET summary_last_sent_at = now() WHERE summary_last_sent_at IS NULL;

-- Toma (y marca como enviados) los asistentes Intelligence a los que les toca resumen.
-- Atómico: si hubiera dos procesos, cada asistente lo toma uno solo.
CREATE OR REPLACE FUNCTION claim_due_summaries(p_limit INTEGER DEFAULT 20)
RETURNS TABLE(id UUID, user_id UUID, business_name TEXT, slug TEXT, summary_frequency TEXT, summary_email TEXT, previous_sent_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT c.id, c.summary_last_sent_at
      FROM myia_page_config c
     WHERE c.is_active = TRUE
       AND COALESCE(c.payment_plan, c.plan) = 'intelligence'
       AND c.summary_frequency IN ('daily', 'weekly')
       AND (c.summary_last_sent_at IS NULL OR c.summary_last_sent_at <
            now() - CASE WHEN c.summary_frequency = 'daily' THEN INTERVAL '23 hours' ELSE INTERVAL '6 days 23 hours' END)
     ORDER BY c.summary_last_sent_at NULLS FIRST
     LIMIT GREATEST(p_limit, 1)
     FOR UPDATE SKIP LOCKED
  )
  UPDATE myia_page_config p
     SET summary_last_sent_at = now()
    FROM due
   WHERE p.id = due.id
  RETURNING p.id, p.user_id, p.business_name, p.slug, p.summary_frequency, p.summary_email, due.summary_last_sent_at;
END;
$$;

REVOKE ALL ON FUNCTION claim_due_summaries(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_due_summaries(INTEGER) TO service_role;
