-- =====================================================================
-- ChatWith · Migración 002: historial de pagos permanente por cuenta
-- Libro de movimientos de solo agregar: nada se actualiza ni se borra.
-- Sobrevive al borrado de páginas (page_id queda en NULL, con snapshot del nombre).
-- =====================================================================

CREATE TABLE IF NOT EXISTS account_payments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL,              -- sin FK: el registro sobrevive aunque se borre el usuario
  user_email    TEXT,                       -- snapshot al momento del movimiento
  page_id       UUID REFERENCES myia_page_config(id) ON DELETE SET NULL,
  page_label    TEXT,                       -- snapshot (slug o nombre) para cuando la página ya no exista
  provider      TEXT NOT NULL CHECK (provider IN ('mercadopago', 'dev')),
  kind          TEXT NOT NULL CHECK (kind IN ('subscription_created', 'subscription_status', 'charge', 'dev_checkout')),
  provider_id   TEXT,                       -- id de preapproval / authorized_payment / payment en MP
  plan          TEXT,
  billing_type  TEXT,
  amount        NUMERIC(12, 2),
  currency      TEXT DEFAULT 'ARS',
  status        TEXT NOT NULL,              -- pending | authorized | paused | cancelled | approved | rejected | ...
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  raw           JSONB,                      -- respuesta de MP sin datos de tarjeta
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotencia: el mismo evento de MP (reintentos del webhook) no se duplica.
CREATE UNIQUE INDEX IF NOT EXISTS uq_account_payments_event
  ON account_payments (provider, kind, COALESCE(provider_id, ''), status);
CREATE INDEX IF NOT EXISTS idx_account_payments_user ON account_payments (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_account_payments_page ON account_payments (page_id);

-- Solo agregar: bloquear UPDATE y DELETE incluso para el backend.
CREATE OR REPLACE FUNCTION account_payments_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Permitir que la FK deje page_id en NULL cuando se borra la página.
  IF TG_OP = 'UPDATE'
     AND NEW.page_id IS NULL AND OLD.page_id IS NOT NULL
     AND (to_jsonb(NEW) - 'page_id') = (to_jsonb(OLD) - 'page_id') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'account_payments es de solo agregar (% bloqueado)', TG_OP;
END;
$$;
ALTER FUNCTION account_payments_append_only() SET search_path = public;

DROP TRIGGER IF EXISTS trg_account_payments_append_only ON account_payments;
CREATE TRIGGER trg_account_payments_append_only
  BEFORE UPDATE OR DELETE ON account_payments
  FOR EACH ROW EXECUTE FUNCTION account_payments_append_only();

ALTER TABLE account_payments ENABLE ROW LEVEL SECURITY;
