-- ============================================================================
-- MISTI ORDERS — MIGRATION 0013: GLOBAL CURRENCY + BYOK GATEWAY (RAZORPAY/STRIPE)
-- ============================================================================

-- 1. RESTAURANT SETTINGS: COUNTRY, CURRENCY, TIMEZONE, TAX LABELS & ENCRYPTED BYOK GATEWAY
ALTER TABLE public.restaurant_settings
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'IN',
  ADD COLUMN IF NOT EXISTS currency_code text NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS tax_label text NOT NULL DEFAULT 'GST',
  ADD COLUMN IF NOT EXISTS tax_id_label text NOT NULL DEFAULT 'GSTIN',
  ADD COLUMN IF NOT EXISTS payment_gateway text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS gateway_mode text NOT NULL DEFAULT 'test',
  ADD COLUMN IF NOT EXISTS gateway_key_id text,
  ADD COLUMN IF NOT EXISTS gateway_key_secret_enc text,
  ADD COLUMN IF NOT EXISTS allow_table_online_pay boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS allow_table_cash_pay boolean NOT NULL DEFAULT true;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.restaurant_settings'::regclass
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) ILIKE '%payment_gateway%'
        OR pg_get_constraintdef(oid) ILIKE '%gateway_mode%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.restaurant_settings DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.restaurant_settings
  ADD CONSTRAINT restaurant_settings_payment_gateway_check
  CHECK (payment_gateway IN ('none', 'razorpay', 'stripe'));

ALTER TABLE public.restaurant_settings
  ADD CONSTRAINT restaurant_settings_gateway_mode_check
  CHECK (gateway_mode IN ('test', 'live'));

-- 2. BILLS: ALLOW RAZORPAY & STRIPE AS PAYMENT METHODS + GATEWAY ORDER REF
ALTER TABLE public.bills
  ADD COLUMN IF NOT EXISTS currency_code text NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS gateway_provider text,
  ADD COLUMN IF NOT EXISTS gateway_order_id text;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.bills'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%payment_method%'
  LOOP
    EXECUTE format('ALTER TABLE public.bills DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.bills
  ADD CONSTRAINT bills_payment_method_check
  CHECK (payment_method IN (
    'cash',
    'counter_upi',
    'counter_card',
    'online_upi',
    'razorpay',
    'stripe',
    'other'
  ));
