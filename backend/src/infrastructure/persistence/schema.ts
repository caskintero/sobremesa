export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY,
  sku text UNIQUE NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  currency char(3) NOT NULL DEFAULT 'COP',
  stock integer NOT NULL CHECK (stock >= 0)
);

CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS deliveries (
  id uuid PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers(id),
  address_line text NOT NULL,
  city text NOT NULL,
  region text NOT NULL,
  postal_code text NOT NULL,
  status text NOT NULL,
  product_id uuid,
  quantity integer,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY,
  reference text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id),
  delivery_id uuid NOT NULL UNIQUE REFERENCES deliveries(id),
  product_id uuid NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  product_amount_cents integer NOT NULL,
  base_fee_cents integer NOT NULL,
  delivery_fee_cents integer NOT NULL,
  total_cents integer NOT NULL,
  currency char(3) NOT NULL,
  status text NOT NULL,
  external_id text,
  card_brand text,
  card_last_four char(4),
  status_message text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS deliveries_customer_idx ON deliveries (customer_id);
CREATE INDEX IF NOT EXISTS transactions_customer_idx ON transactions (customer_id);
`

export const PRODUCT_COLUMNS = 'id, sku, name, description, price_cents, currency, stock'
export const CUSTOMER_COLUMNS = 'id, full_name, email, phone, created_at'
export const DELIVERY_COLUMNS =
  'id, customer_id, address_line, city, region, postal_code, status, product_id, quantity, created_at'
export const TRANSACTION_COLUMNS = `id, reference, customer_id, delivery_id, product_id, quantity,
  product_amount_cents, base_fee_cents, delivery_fee_cents, total_cents, currency, status,
  external_id, card_brand, card_last_four, status_message, created_at, updated_at`
