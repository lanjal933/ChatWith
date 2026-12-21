-- =====================================================================
-- ChatWith · Migración 003: IA compartida blindada y mensajes extra
--  1) Saldo de mensajes extra por asistente (packs comprados, no vencen).
--  2) Compras de packs con Mercado Pago, acreditadas UNA sola vez.
--  3) Tope global diario de mensajes de IA (protege la factura de Gemini).
--  4) consume_chat_message / refund_chat_message: cupo del plan → saldo extra.
-- Es idempotente: se puede correr más de una vez.
-- =====================================================================

-- 1) Saldo extra ------------------------------------------------------
ALTER TABLE myia_page_config ADD COLUMN IF NOT EXISTS extra_messages INTEGER NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE myia_page_config ADD CONSTRAINT myia_page_config_extra_messages_nonneg CHECK (extra_messages >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Último aviso de cupo enviado al dueño, ej. '2026-11:80' (evita mandar el mismo aviso dos veces).
ALTER TABLE myia_page_config ADD COLUMN IF NOT EXISTS quota_alert_sent TEXT;

-- 2) Compras de packs -------------------------------------------------
CREATE TABLE IF NOT EXISTS message_credit_purchases (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  page_id         UUID REFERENCES myia_page_config(id) ON DELETE SET NULL,
  pack_id         TEXT NOT NULL,
  messages        INTEGER NOT NULL CHECK (messages > 0),
  amount          NUMERIC(12, 2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'ARS',
  status          TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected | cancelled | refunded | ...
  mp_preference_id TEXT,
  mp_payment_id   TEXT UNIQUE,
  credited_at     TIMESTAMPTZ,                      -- cuándo se sumaron los mensajes (una sola vez)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_credit_purchases_page ON message_credit_purchases (page_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_purchases_user ON message_credit_purchases (user_id, created_at DESC);
ALTER TABLE message_credit_purchases ENABLE ROW LEVEL SECURITY;

-- El historial de pagos acepta compras de packs.
ALTER TABLE account_payments DROP CONSTRAINT IF EXISTS account_payments_kind_check;
ALTER TABLE account_payments ADD CONSTRAINT account_payments_kind_check
  CHECK (kind IN ('subscription_created', 'subscription_status', 'charge', 'dev_checkout', 'credit_pack'));

-- Acredita un pack aprobado. Idempotente: si ya se acreditó, no suma de nuevo.
CREATE OR REPLACE FUNCTION credit_message_pack(p_purchase_id UUID, p_payment_id TEXT)
RETURNS TABLE(credited BOOLEAN, page_id UUID, messages INTEGER, extra_after INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_page UUID;
  v_msgs INTEGER;
  v_extra INTEGER;
BEGIN
  UPDATE message_credit_purchases c
     SET status = 'approved', mp_payment_id = COALESCE(c.mp_payment_id, p_payment_id), credited_at = now(), updated_at = now()
   WHERE c.id = p_purchase_id AND c.credited_at IS NULL AND c.page_id IS NOT NULL
  RETURNING c.page_id, c.messages INTO v_page, v_msgs;

  IF NOT FOUND THEN
    SELECT c.page_id, c.messages INTO v_page, v_msgs FROM message_credit_purchases c WHERE c.id = p_purchase_id;
    SELECT p.extra_messages INTO v_extra FROM myia_page_config p WHERE p.id = v_page;
    RETURN QUERY SELECT FALSE, v_page, COALESCE(v_msgs, 0), COALESCE(v_extra, 0);
    RETURN;
  END IF;

  UPDATE myia_page_config p SET extra_messages = p.extra_messages + v_msgs WHERE p.id = v_page
  RETURNING p.extra_messages INTO v_extra;
  RETURN QUERY SELECT TRUE, v_page, v_msgs, COALESCE(v_extra, 0);
END;
$$;

-- 3) Tope global diario ------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_usage_daily (
  day       DATE PRIMARY KEY,
  messages  INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE ai_usage_daily ENABLE ROW LEVEL SECURITY;

-- 4) Consumo: primero el cupo del mes, después el saldo extra ----------
-- reason: ok | page_limit | global_cap.  source: plan | extra | none.
CREATE OR REPLACE FUNCTION consume_chat_message(p_page_id UUID, p_global_cap INTEGER DEFAULT 0)
RETURNS TABLE(allowed BOOLEAN, used INTEGER, msg_limit INTEGER, extra_left INTEGER, source TEXT, reason TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now   TIMESTAMP := now() AT TIME ZONE 'America/Argentina/Buenos_Aires';
  v_month INTEGER := EXTRACT(MONTH FROM v_now)::INTEGER;
  v_year  INTEGER := EXTRACT(YEAR  FROM v_now)::INTEGER;
  v_day   DATE    := v_now::DATE;
  v_used  INTEGER;
  v_limit INTEGER;
  v_extra INTEGER;
BEGIN
  -- Tope global: reserva un lugar del día o corta.
  IF COALESCE(p_global_cap, 0) > 0 THEN
    INSERT INTO ai_usage_daily AS u (day, messages) VALUES (v_day, 1)
    ON CONFLICT (day) DO UPDATE SET messages = u.messages + 1 WHERE u.messages < p_global_cap;
    IF NOT FOUND THEN
      SELECT COALESCE(c.messages_used_this_month, 0), COALESCE(c.messages_limit, 0), COALESCE(c.extra_messages, 0)
        INTO v_used, v_limit, v_extra FROM myia_page_config c WHERE c.id = p_page_id;
      RETURN QUERY SELECT FALSE, COALESCE(v_used, 0), COALESCE(v_limit, 0), COALESCE(v_extra, 0), 'none'::TEXT, 'global_cap'::TEXT;
      RETURN;
    END IF;
  END IF;

  -- Cupo del plan (con cambio de mes).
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
  RETURNING p.messages_used_this_month, COALESCE(p.messages_limit, 0), p.extra_messages INTO v_used, v_limit, v_extra;
  IF FOUND THEN
    RETURN QUERY SELECT TRUE, v_used, v_limit, v_extra, 'plan'::TEXT, 'ok'::TEXT;
    RETURN;
  END IF;

  -- Saldo extra.
  UPDATE myia_page_config p SET extra_messages = p.extra_messages - 1
   WHERE p.id = p_page_id AND p.extra_messages > 0
  RETURNING COALESCE(p.messages_used_this_month, 0), COALESCE(p.messages_limit, 0), p.extra_messages INTO v_used, v_limit, v_extra;
  IF FOUND THEN
    RETURN QUERY SELECT TRUE, v_used, v_limit, v_extra, 'extra'::TEXT, 'ok'::TEXT;
    RETURN;
  END IF;

  -- Sin cupo: se libera el lugar reservado del tope global.
  IF COALESCE(p_global_cap, 0) > 0 THEN
    UPDATE ai_usage_daily SET messages = GREATEST(messages - 1, 0) WHERE day = v_day;
  END IF;
  SELECT COALESCE(c.messages_used_this_month, 0), COALESCE(c.messages_limit, 0), COALESCE(c.extra_messages, 0)
    INTO v_used, v_limit, v_extra FROM myia_page_config c WHERE c.id = p_page_id;
  RETURN QUERY SELECT FALSE, COALESCE(v_used, 0), COALESCE(v_limit, 0), COALESCE(v_extra, 0), 'none'::TEXT, 'page_limit'::TEXT;
END;
$$;

-- Devuelve el mensaje si la IA no respondió (al cupo o al saldo del que salió).
CREATE OR REPLACE FUNCTION refund_chat_message(p_page_id UUID, p_source TEXT, p_global BOOLEAN DEFAULT FALSE)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_source = 'extra' THEN
    UPDATE myia_page_config SET extra_messages = extra_messages + 1 WHERE id = p_page_id;
  ELSIF p_source = 'plan' THEN
    UPDATE myia_page_config SET messages_used_this_month = GREATEST(COALESCE(messages_used_this_month, 0) - 1, 0) WHERE id = p_page_id;
  END IF;
  IF p_global THEN
    UPDATE ai_usage_daily SET messages = GREATEST(messages - 1, 0)
     WHERE day = (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::DATE;
  END IF;
END;
$$;

-- Solo el backend (service_role) puede llamarlas.
REVOKE ALL ON FUNCTION consume_chat_message(UUID, INTEGER)          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION refund_chat_message(UUID, TEXT, BOOLEAN)     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION credit_message_pack(UUID, TEXT)              FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION consume_chat_message(UUID, INTEGER)       TO service_role;
GRANT EXECUTE ON FUNCTION refund_chat_message(UUID, TEXT, BOOLEAN)  TO service_role;
GRANT EXECUTE ON FUNCTION credit_message_pack(UUID, TEXT)           TO service_role;
