-- =====================================================================
-- ChatWith · Migración 009: panel de administración, visitas y avisos de venta
-- Correr en Supabase > SQL Editor. Se puede correr más de una vez.
-- =====================================================================

-- El historial de pagos no aceptaba PayPal: sus movimientos se perdían.
ALTER TABLE account_payments DROP CONSTRAINT IF EXISTS account_payments_provider_check;
ALTER TABLE account_payments ADD CONSTRAINT account_payments_provider_check
  CHECK (provider IN ('mercadopago', 'paypal', 'dev'));

-- Visitas agregadas por día. Sin IP, sin cookies y sin ningún identificador de la persona.
CREATE TABLE IF NOT EXISTS web_visits (
  day     DATE    NOT NULL,
  path    TEXT    NOT NULL,
  source  TEXT    NOT NULL DEFAULT '',   -- dominio de origen; solo se anota al empezar la visita
  device  TEXT    NOT NULL,              -- celular | computadora
  views   INTEGER NOT NULL DEFAULT 0,    -- páginas vistas
  visits  INTEGER NOT NULL DEFAULT 0,    -- visitas que empezaron en esta fila
  PRIMARY KEY (day, path, source, device)
);
ALTER TABLE web_visits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION track_visit(p_day DATE, p_path TEXT, p_source TEXT, p_device TEXT, p_new INTEGER)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO web_visits (day, path, source, device, views, visits)
  VALUES (p_day, p_path, p_source, p_device, 1, p_new)
  ON CONFLICT (day, path, source, device)
  DO UPDATE SET views = web_visits.views + 1, visits = web_visits.visits + EXCLUDED.visits;
$$;
ALTER FUNCTION track_visit(DATE, TEXT, TEXT, TEXT, INTEGER) SET search_path = public;
REVOKE ALL ON FUNCTION track_visit(DATE, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION track_visit(DATE, TEXT, TEXT, TEXT, INTEGER) TO service_role;

-- Un aviso por venta, aunque el proveedor de pago repita la notificación.
CREATE TABLE IF NOT EXISTS owner_notices (
  key        TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE owner_notices ENABLE ROW LEVEL SECURITY;
