-- =====================================================================
-- ChatWith · Migración 005: verificación del email de resúmenes
-- Los resúmenes solo van al email de la cuenta o a otro que se haya verificado
-- con un código enviado a ese email. El código se guarda hasheado.
-- =====================================================================

CREATE TABLE IF NOT EXISTS summary_email_verifications (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      UUID NOT NULL REFERENCES myia_page_config(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL,
  email        TEXT NOT NULL,
  code_hash    TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ NOT NULL,
  verified_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_summary_verif_page ON summary_email_verifications (page_id, created_at DESC);
ALTER TABLE summary_email_verifications ENABLE ROW LEVEL SECURITY;
