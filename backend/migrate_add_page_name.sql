-- Agregar columna page_name a myia_page_config
ALTER TABLE myia_page_config
ADD COLUMN IF NOT EXISTS page_name TEXT;

-- Agregar índice para búsqueda por page_name
CREATE INDEX IF NOT EXISTS idx_myia_page_config_page_name ON myia_page_config(page_name);
