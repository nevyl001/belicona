-- Tienda Oficial Belicona
-- Disponible = físico - reservado para pago - pagado por preparar

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  address text NOT NULL
);

INSERT INTO warehouses (code, name, address)
VALUES ('aldana', 'Aldana', 'Aldana, Azcapotzalco, Ciudad de México')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS admin_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
  status text NOT NULL DEFAULT 'authorized' CHECK (status IN ('authorized', 'invited', 'active', 'revoked')),
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text,
  supabase_user_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('activate', 'recover')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  window_started_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  photo_path text,
  unit_kind text NOT NULL DEFAULT 'lata' CHECK (unit_kind IN ('lata', 'pieza')),
  unit_label text NOT NULL DEFAULT 'lata',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS presentations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid REFERENCES articles(id),
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS presentation_components (
  presentation_id uuid NOT NULL REFERENCES presentations(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES articles(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (presentation_id, article_id)
);

CREATE TABLE IF NOT EXISTS inventory (
  article_id uuid NOT NULL REFERENCES articles(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  physical integer NOT NULL DEFAULT 0 CHECK (physical >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  paid_to_prepare integer NOT NULL DEFAULT 0 CHECK (paid_to_prepare >= 0),
  version integer NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, warehouse_id)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES articles(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  kind text NOT NULL CHECK (kind IN ('entrada', 'merma', 'correccion', 'reserva', 'pago', 'despacho', 'liberacion')),
  previous_physical integer NOT NULL,
  new_physical integer NOT NULL,
  delta integer NOT NULL,
  reason text NOT NULL,
  actor_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coverage_zones (
  cp text PRIMARY KEY CHECK (cp ~ '^[0-9]{5}$'),
  entidad text NOT NULL,
  municipio text NOT NULL,
  fee_cents integer CHECK (fee_cents IS NULL OR fee_cents >= 0),
  status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'activo', 'pausado')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

CREATE TABLE IF NOT EXISTS store_settings (
  key text PRIMARY KEY,
  value text NOT NULL
);

INSERT INTO store_settings (key, value)
VALUES (
  'payment_confirmed_message',
  '¡Gracias por tu compra! Confirmamos el pago de tu pedido {folio}. Lo enviaremos en un plazo de 2 a 3 días.'
)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio text NOT NULL UNIQUE,
  access_token_hash text NOT NULL UNIQUE,
  idempotency_key text NOT NULL UNIQUE,
  idempotency_hash text NOT NULL,
  payment_status text NOT NULL DEFAULT 'pendiente_enlace',
  fulfillment_status text NOT NULL DEFAULT 'sin_enviar',
  review_required boolean NOT NULL DEFAULT false,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  street text NOT NULL,
  exterior_number text NOT NULL,
  interior_number text,
  colonia text NOT NULL,
  cp text NOT NULL CHECK (cp ~ '^[0-9]{5}$'),
  municipio text NOT NULL,
  entidad text NOT NULL,
  references_text text,
  subtotal_cents integer NOT NULL,
  shipping_cents integer NOT NULL,
  total_cents integer NOT NULL,
  clip_url text,
  clip_reference text UNIQUE,
  carrier text,
  tracking_ref text,
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  presentation_id uuid,
  article_name text NOT NULL,
  presentation_name text NOT NULL,
  sku text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL,
  line_total_cents integer NOT NULL,
  photo_path text,
  components jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS order_allocations (
  order_id uuid NOT NULL REFERENCES orders(id),
  article_id uuid NOT NULL REFERENCES articles(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (order_id, article_id)
);

CREATE TABLE IF NOT EXISTS payment_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  file_path text NOT NULL,
  mime text NOT NULL,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id),
  kind text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE TABLE IF NOT EXISTS folio_counters (
  day text PRIMARY KEY,
  last_value integer NOT NULL
);

ALTER TABLE admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE presentations ENABLE ROW LEVEL SECURITY;
ALTER TABLE presentation_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE coverage_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_outbox ENABLE ROW LEVEL SECURITY;

-- El acceso directo anónimo no lee tablas privadas. El servidor usa el rol de aplicación.
DROP POLICY IF EXISTS articles_public_read ON articles;
CREATE POLICY articles_public_read ON articles
  FOR SELECT
  USING (status = 'published');

DROP POLICY IF EXISTS presentations_public_read ON presentations;
CREATE POLICY presentations_public_read ON presentations
  FOR SELECT
  USING (status = 'active');

CREATE OR REPLACE FUNCTION app_is_admin() RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce(current_setting('app.is_admin', true), '') = 'true';
$$;

DROP POLICY IF EXISTS admin_all_articles ON articles;
CREATE POLICY admin_all_articles ON articles
  FOR ALL
  USING (app_is_admin())
  WITH CHECK (app_is_admin());
