-- ============================================================================
-- MISTI ORDERS — MIGRATION 0010: PHASE 6 TABLE SESSIONS, ORDERS & SECURITY
-- ============================================================================

-- 1. TABLE SESSIONS
CREATE TABLE IF NOT EXISTS public.table_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  session_token text NOT NULL,
  device_id text,
  status text NOT NULL DEFAULT 'active',
  otp_code text,
  otp_verified_at timestamptz,
  otp_attempts integer NOT NULL DEFAULT 0,
  last_ip text,
  last_lat double precision,
  last_lng double precision,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '4 hours'),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.table_sessions
  ADD COLUMN IF NOT EXISTS session_token text,
  ADD COLUMN IF NOT EXISTS device_id text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS otp_code text,
  ADD COLUMN IF NOT EXISTS otp_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS otp_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_ip text,
  ADD COLUMN IF NOT EXISTS last_lat double precision,
  ADD COLUMN IF NOT EXISTS last_lng double precision,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '4 hours'),
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

UPDATE public.table_sessions
SET session_token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
WHERE session_token IS NULL OR trim(session_token) = '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_table_sessions_token_unique
  ON public.table_sessions (session_token);

CREATE INDEX IF NOT EXISTS idx_table_sessions_rest_table_active
  ON public.table_sessions (restaurant_id, table_id, status);

-- 2. ORDERS SECURITY & SESSION COLUMNS
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.table_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS security_mode_used text,
  ADD COLUMN IF NOT EXISTS risk_score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_flags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS customer_ip text,
  ADD COLUMN IF NOT EXISTS customer_lat double precision,
  ADD COLUMN IF NOT EXISTS customer_lng double precision,
  ADD COLUMN IF NOT EXISTS customer_notes text,
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- Ensure orders.status & table_sessions.status accept all Phase 6-8 lifecycle states cleanly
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

  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.table_sessions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.table_sessions DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_lifecycle_check
  CHECK (status IN (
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

ALTER TABLE public.table_sessions
  ADD CONSTRAINT table_sessions_status_check
  CHECK (status IN ('pending_otp', 'verified', 'active', 'closed', 'expired'));

-- 3. ORDER ITEMS SNAPSHOT COLUMNS
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES public.item_variants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS variant_name_snapshot text,
  ADD COLUMN IF NOT EXISTS unit_price numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS addons_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS addons_total numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS item_notes text;

-- 4. WAITER CALLS
CREATE TABLE IF NOT EXISTS public.waiter_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.table_sessions(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT 'Need Assistance',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

ALTER TABLE public.waiter_calls
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.table_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reason text NOT NULL DEFAULT 'Need Assistance',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz;

ALTER TABLE public.waiter_calls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "waiter_calls_staff_select" ON public.waiter_calls;
CREATE POLICY "waiter_calls_staff_select" ON public.waiter_calls
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = waiter_calls.restaurant_id
        AND rm.user_id = auth.uid()
        AND rm.is_active = true
        AND rm.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "waiter_calls_staff_update" ON public.waiter_calls;
CREATE POLICY "waiter_calls_staff_update" ON public.waiter_calls
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = waiter_calls.restaurant_id
        AND rm.user_id = auth.uid()
        AND rm.is_active = true
        AND rm.deleted_at IS NULL
    )
  );

-- 5. REALTIME PUBLICATION (SAFE IDEMPOTENT ADD)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.table_sessions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.waiter_calls;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
