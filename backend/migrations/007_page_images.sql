-- =====================================================================
-- ChatWith · Migración 007: imágenes que el asistente puede mostrar (Automatiza e Intelligence)
-- Cada imagen se sube ya comprimida (máx. ~500 KB) y se guarda acá. El asistente las muestra
-- con Markdown apuntando a /api/myia/images/<id>. Solo el backend (service role) toca la tabla.
-- Es idempotente: se puede correr más de una vez.
-- =====================================================================

CREATE TABLE IF NOT EXISTS myia_images (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  mime        TEXT NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  size_bytes  INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 600000),
  data_b64    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_myia_images_user ON myia_images(user_id);

ALTER TABLE myia_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON myia_images FROM anon, authenticated;
