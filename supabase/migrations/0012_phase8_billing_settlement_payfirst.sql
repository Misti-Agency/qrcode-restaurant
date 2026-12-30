-- ============================================================================
-- MISTI ORDERS — MIGRATION 0012: PHASE 8 TABLE BILLING, RECEIPTS & PAY-FIRST
-- ============================================================================

-- 1. RESTAURANT SETTINGS: PAY-FIRST UPI & GST INVOICE FIELDS
ALTER TABLE public.restaurant_settings
  ADD COLUMN IF NOT EXISTS pay_first_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS upi_id text,
  ADD COLUMN IF NOT EXISTS upi_payee_name text,
  ADD COLUMN IF NOT EXISTS gstin text,
  ADD COLUMN IF NOT EXISTS bill_footer_note text DEFAULT 'Thank you for dining with us! Visit again.';

-- 2. BILLS TABLE: COMPLETE INVOICE & SETTLEMENT COLUMNS
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'bills'
      AND column_name = 'bill_number'
      AND data_type <> 'text'
  ) THEN
    ALTER TABLE public.bills ALTER COLUMN bill_number DROP DEFAULT;
    ALTER TABLE public.bills ALTER COLUMN bill_number TYPE text USING bill_number::text;
  END IF;
END $$;

ALTER TABLE public.bills
  ADD COLUMN IF NOT EXISTS bill_number text,
  ADD COLUMN IF NOT EXISTS table_id uuid REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS table_session_id uuid REFERENCES public.table_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subtotal numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge_amount numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gst_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grand_total numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'cash',
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS settled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS items_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS order_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS customer_phone text,
  ADD COLUMN IF NOT EXISTS notes text;

-- Relax & standardize bills check constraints safely
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.bills'::regclass
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) ILIKE '%payment_status%'
        OR pg_get_constraintdef(oid) ILIKE '%payment_method%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.bills DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.bills
  ADD CONSTRAINT bills_payment_status_check
  CHECK (payment_status IN ('unpaid', 'paid', 'refunded', 'void'));

ALTER TABLE public.bills
  ADD CONSTRAINT bills_payment_method_check
  CHECK (payment_method IN ('cash', 'counter_upi', 'counter_card', 'online_upi', 'other'));

CREATE INDEX IF NOT EXISTS idx_bills_rest_paid_at
  ON public.bills (restaurant_id, payment_status, paid_at DESC);

-- 3. ORDERS TABLE: BILLING LINK & PAY-FIRST STATUS
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS bill_id uuid REFERENCES public.bills(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_billed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS payment_reference text;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_lifecycle_check
  CHECK (status IN (
    'pending_payment',
    'pending_otp',
    'needs_check',
    'pending_approval',
    'approved',
    'preparing',
    'ready',
    'served',
    'rejected',
    'cancelled'
  ));

-- 4. ADD BILLS TO REALTIME PUBLICATION
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.bills;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
