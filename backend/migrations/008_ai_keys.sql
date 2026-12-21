-- =====================================================================
-- ChatWith · Migración 008: clave de IA propia de cada cliente (Google, OpenAI o Anthropic)
-- Cada cuenta trae su propia API key; el asistente responde con ella y el gasto de IA lo paga
-- el cliente. La clave se guarda cifrada (AES-256-GCM) con AI_KEYS_ENCRYPTION_KEY, que vive solo
-- en el entorno del backend: ni la base ni el navegador ven la clave en claro.
-- Solo el backend (service role) toca la tabla. Es idempotente: se puede correr más de una vez.
-- =====================================================================

CREATE TABLE IF NOT EXISTS myia_ai_keys (
  user_id      UUID PRIMARY KEY,
  provider     TEXT NOT NULL CHECK (provider IN ('google', 'openai', 'anthropic')),
  model        TEXT NOT NULL CHECK (char_length(model) BETWEEN 1 AND 120),
  key_enc      TEXT NOT NULL,
  key_last4    TEXT NOT NULL CHECK (char_length(key_last4) <= 4),
  status       TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'invalid')),
  verified_at  TIMESTAMPTZ,
  last_error   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE myia_ai_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON myia_ai_keys FROM anon, authenticated;
