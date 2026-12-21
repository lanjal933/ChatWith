-- Agregar columnas faltantes a myia_page_config para el modelo SaaS
ALTER TABLE myia_page_config
ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'unpaid',
ADD COLUMN IF NOT EXISTS payment_plan TEXT,
ADD COLUMN IF NOT EXISTS billing_type TEXT DEFAULT 'monthly',
ADD COLUMN IF NOT EXISTS subscription_status TEXT DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS subscription_id TEXT,
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS payment_date TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS messages_limit INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS minimum_months INTEGER DEFAULT 3;

-- Agregar índices para optimizar búsquedas
CREATE INDEX IF NOT EXISTS idx_myia_page_config_payment_status ON myia_page_config(payment_status);
CREATE INDEX IF NOT EXISTS idx_myia_page_config_subscription_status ON myia_page_config(subscription_status);
CREATE INDEX IF NOT EXISTS idx_myia_page_config_is_active ON myia_page_config(is_active);
CREATE INDEX IF NOT EXISTS idx_myia_page_config_subscription_id ON myia_page_config(subscription_id);
