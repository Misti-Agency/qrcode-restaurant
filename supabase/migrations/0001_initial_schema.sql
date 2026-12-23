-- ============================================================================
-- MISTI ORDERS — PHASE 1 MIGRATION 0001: INITIAL MULTI-TENANT SCHEMA (MVP)
-- ============================================================================
-- Future V2+ tables RESERVED (do NOT create in MVP, schema is ready for them):
--   - branches (multi-branch chains linking to organizations)
--   - payments (pluggable online gateway records: Razorpay Route / Stripe / webhooks)
--   - refunds (linked to payments)
--   - subscriptions (SaaS billing plans per restaurant)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper trigger function: auto-update updated_at timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. ROLES (System lookup table)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  code text PRIMARY KEY CHECK (code IN ('super_admin', 'owner', 'cashier', 'waiter', 'kitchen')),
  label text NOT NULL,
  description text NOT NULL
);

INSERT INTO public.roles (code, label, description) VALUES
  ('super_admin', 'Super Admin', 'Platform owner who manages restaurants and platform audits'),
  ('owner', 'Restaurant Owner', 'Full management of a single restaurant'),
  ('cashier', 'Cashier / Billing', 'Approves orders, views table OTPs, settles bills and closes sessions'),
  ('waiter', 'Waiter / Staff', 'Manages table occupancy, waiter calls, OTP verification and serves ready orders'),
  ('kitchen', 'Kitchen Staff', 'Sees approved orders only and marks preparing/ready')
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. RESTAURANTS (Master tenant table)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  logo_url text,
  primary_color text NOT NULL DEFAULT '#ea580c',
  secondary_color text NOT NULL DEFAULT '#0f172a',
  welcome_message_en text DEFAULT 'Welcome! Browse our menu and order directly from your table.',
  welcome_message_gu text DEFAULT 'સ્વાગત છે! મેનુ જુઓ અને તમારા ટેબલ પરથી સીધો ઓર્ડર કરો.',
  welcome_message_hi text DEFAULT 'स्वागत है! मेन्यू देखें और अपनी टेबल से सीधे ऑर्डर करें।',
  phone text,
  address text,
  latitude double precision CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  longitude double precision CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_restaurants_updated_at
  BEFORE UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. PROFILES (1-to-1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text,
  phone text,
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'gu', 'hi')),
  is_super_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent non-super-admins from escalating themselves to super_admin
CREATE OR REPLACE FUNCTION public.prevent_super_admin_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
    IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_super_admin = true
      ) THEN
        RAISE EXCEPTION 'Forbidden: cannot modify is_super_admin flag';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_super_admin_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_super_admin_escalation();

-- Auto-create profile when a new Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, is_super_admin)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 4. RESTAURANT_MEMBERS (Staff assignments per restaurant)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_code text NOT NULL REFERENCES public.roles(code) CHECK (role_code <> 'super_admin'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, user_id)
);

CREATE INDEX idx_restaurant_members_user ON public.restaurant_members (user_id) WHERE is_active = true;
CREATE INDEX idx_restaurant_members_restaurant ON public.restaurant_members (restaurant_id);

CREATE TRIGGER trg_restaurant_members_updated_at
  BEFORE UPDATE ON public.restaurant_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. RESTAURANT_SETTINGS (1-to-1 configuration per restaurant)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurant_settings (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  security_mode text NOT NULL DEFAULT 'simple_manual'
    CHECK (security_mode IN ('strict_otp', 'smart_risk', 'simple_manual')),
  auto_approve_after_verified boolean NOT NULL DEFAULT false,
  gps_radius_meters integer NOT NULL DEFAULT 100 CHECK (gps_radius_meters BETWEEN 20 AND 5000),
  allowed_wifi_ips text[] NOT NULL DEFAULT '{}',
  session_expiry_hours integer NOT NULL DEFAULT 4 CHECK (session_expiry_hours BETWEEN 1 AND 24),
  gst_enabled boolean NOT NULL DEFAULT false,
  gstin text,
  tax_percent numeric(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_percent BETWEEN 0 AND 100),
  split_cgst_sgst boolean NOT NULL DEFAULT true,
  service_charge_percent numeric(5, 2) NOT NULL DEFAULT 0.00 CHECK (service_charge_percent BETWEEN 0 AND 100),
  currency_code text NOT NULL DEFAULT 'INR',
  currency_symbol text NOT NULL DEFAULT '₹',
  default_language text NOT NULL DEFAULT 'en' CHECK (default_language IN ('en', 'gu', 'hi')),
  enabled_languages text[] NOT NULL DEFAULT ARRAY['en', 'gu', 'hi'],
  opening_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  feature_flags jsonb NOT NULL DEFAULT '{"waiter_call": true, "order_notes": true, "counter_upi": true}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_restaurant_settings_updated_at
  BEFORE UPDATE ON public.restaurant_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create default settings whenever a new restaurant is inserted
CREATE OR REPLACE FUNCTION public.handle_new_restaurant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.restaurant_settings (restaurant_id)
  VALUES (NEW.id)
  ON CONFLICT (restaurant_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_restaurant_create_settings
  AFTER INSERT ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_restaurant();

-- ----------------------------------------------------------------------------
-- 6. RESTAURANT_TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_number text NOT NULL,
  label text,
  seating_capacity integer NOT NULL DEFAULT 4 CHECK (seating_capacity BETWEEN 1 AND 50),
  status text NOT NULL DEFAULT 'free' CHECK (status IN ('free', 'occupied', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, table_number)
);

CREATE INDEX idx_restaurant_tables_restaurant ON public.restaurant_tables (restaurant_id);

CREATE TRIGGER trg_restaurant_tables_updated_at
  BEFORE UPDATE ON public.restaurant_tables
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. QR_CODES (Public table identifier tokens, revocable)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.qr_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  is_active boolean NOT NULL DEFAULT true,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_one_active_qr_per_table
  ON public.qr_codes (table_id) WHERE is_active = true;
CREATE INDEX idx_qr_codes_restaurant ON public.qr_codes (restaurant_id);

-- ----------------------------------------------------------------------------
-- 8. MENU_CATEGORIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name_en text NOT NULL CHECK (char_length(trim(name_en)) >= 1),
  name_gu text,
  name_hi text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_menu_categories_restaurant ON public.menu_categories (restaurant_id, sort_order);

CREATE TRIGGER trg_menu_categories_updated_at
  BEFORE UPDATE ON public.menu_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. MENU_ITEMS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.menu_categories(id) ON DELETE CASCADE,
  name_en text NOT NULL CHECK (char_length(trim(name_en)) >= 1),
  name_gu text,
  name_hi text,
  description_en text,
  description_gu text,
  description_hi text,
  base_price numeric(10, 2) NOT NULL CHECK (base_price >= 0),
  dietary_type text NOT NULL DEFAULT 'veg' CHECK (dietary_type IN ('veg', 'non_veg', 'egg')),
  image_url text,
  is_available boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_menu_items_restaurant_cat ON public.menu_items (restaurant_id, category_id, sort_order);

CREATE TRIGGER trg_menu_items_updated_at
  BEFORE UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. ITEM_VARIANTS (e.g. Half / Full / Large)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.item_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name_en text NOT NULL,
  name_gu text,
  name_hi text,
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  is_default boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_item_variants_item ON public.item_variants (menu_item_id);
CREATE INDEX idx_item_variants_restaurant ON public.item_variants (restaurant_id);

CREATE TRIGGER trg_item_variants_updated_at
  BEFORE UPDATE ON public.item_variants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. ADD_ONS & MENU_ITEM_ADD_ONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.add_ons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name_en text NOT NULL,
  name_gu text,
  name_hi text,
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_add_ons_restaurant ON public.add_ons (restaurant_id);

CREATE TRIGGER trg_add_ons_updated_at
  BEFORE UPDATE ON public.add_ons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.menu_item_add_ons (
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  add_on_id uuid NOT NULL REFERENCES public.add_ons(id) ON DELETE CASCADE,
  PRIMARY KEY (menu_item_id, add_on_id)
);

CREATE INDEX idx_menu_item_add_ons_restaurant ON public.menu_item_add_ons (restaurant_id);

-- ----------------------------------------------------------------------------
-- 12. DEVICE_SESSIONS (Anonymous customer browser devices, blockable)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  device_token_hash text NOT NULL UNIQUE,
  ip_hash text,
  user_agent_hash text,
  orders_count integer NOT NULL DEFAULT 0 CHECK (orders_count >= 0),
  rejected_orders_count integer NOT NULL DEFAULT 0 CHECK (rejected_orders_count >= 0),
  is_blocked boolean NOT NULL DEFAULT false,
  blocked_reason text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_device_sessions_restaurant ON public.device_sessions (restaurant_id);

-- ----------------------------------------------------------------------------
-- 13. TABLE_SESSIONS (One active dining session per table -> one combined bill)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'active', 'bill_requested', 'closed', 'expired')),
  join_code_hash text,
  join_code_encrypted text,
  verified_at timestamptz,
  verified_method text CHECK (verified_method IS NULL OR verified_method IN ('strict_otp', 'smart_risk', 'simple_manual', 'staff_override')),
  expires_at timestamptz NOT NULL,
  closed_at timestamptz,
  closed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce strictly AT MOST ONE open session per table
CREATE UNIQUE INDEX idx_one_open_session_per_table
  ON public.table_sessions (table_id)
  WHERE status IN ('pending_verification', 'active', 'bill_requested');

CREATE INDEX idx_table_sessions_restaurant_status ON public.table_sessions (restaurant_id, status);

CREATE TRIGGER trg_table_sessions_updated_at
  BEFORE UPDATE ON public.table_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 14. SESSION_MEMBERS (Multiple customer phones sharing one table session)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.session_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  device_session_id uuid NOT NULL REFERENCES public.device_sessions(id) ON DELETE CASCADE,
  guest_label text,
  is_revoked boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE (table_session_id, device_session_id)
);

CREATE INDEX idx_session_members_session ON public.session_members (table_session_id);
CREATE INDEX idx_session_members_restaurant ON public.session_members (restaurant_id);

-- ----------------------------------------------------------------------------
-- 15. OTP_VERIFICATIONS (Strict Mode 4-digit OTP — NEVER stored in plain text)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.otp_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  otp_hash text NOT NULL,
  otp_encrypted text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 10),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  verified_by_staff_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_otp_verifications_session ON public.otp_verifications (table_session_id, created_at DESC);
CREATE INDEX idx_otp_verifications_restaurant ON public.otp_verifications (restaurant_id);

-- ----------------------------------------------------------------------------
-- 16. ORDERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  device_session_id uuid REFERENCES public.device_sessions(id) ON DELETE SET NULL,
  order_number integer NOT NULL CHECK (order_number > 0),
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN (
      'pending_verification',
      'pending_approval',
      'needs_check',
      'approved',
      'preparing',
      'ready',
      'served',
      'rejected',
      'cancelled'
    )),
  idempotency_key text NOT NULL,
  subtotal numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
  risk_score integer CHECK (risk_score IS NULL OR (risk_score BETWEEN 0 AND 100)),
  risk_signals jsonb NOT NULL DEFAULT '{}'::jsonb,
  customer_notes text,
  rejection_reason text,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  rejected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejected_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, idempotency_key)
);

CREATE INDEX idx_orders_restaurant_status ON public.orders (restaurant_id, status, created_at DESC);
CREATE INDEX idx_orders_session ON public.orders (table_session_id);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 17. ORDER_ITEMS (Price & name snapshots frozen at order time)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.item_variants(id) ON DELETE SET NULL,
  item_name_snapshot text NOT NULL,
  variant_name_snapshot text,
  add_ons_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  unit_price numeric(10, 2) NOT NULL CHECK (unit_price >= 0),
  add_ons_total numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (add_ons_total >= 0),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  line_total numeric(10, 2) NOT NULL CHECK (line_total >= 0),
  special_instructions text,
  is_cancelled boolean NOT NULL DEFAULT false,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_items_order ON public.order_items (order_id);
CREATE INDEX idx_order_items_restaurant ON public.order_items (restaurant_id);

-- ----------------------------------------------------------------------------
-- 18. ORDER_STATUS_HISTORY (Full traceability of every order step)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_status_history_order ON public.order_status_history (order_id, created_at);
CREATE INDEX idx_order_status_history_restaurant ON public.order_status_history (restaurant_id);

-- ----------------------------------------------------------------------------
-- 19. BILLS (One combined bill per table session — server calculated)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL UNIQUE REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  bill_number text NOT NULL,
  subtotal numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
  discount_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  discount_reason text,
  service_charge_percent numeric(5, 2) NOT NULL DEFAULT 0.00 CHECK (service_charge_percent >= 0),
  service_charge_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (service_charge_amount >= 0),
  tax_percent numeric(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_percent >= 0),
  tax_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  cgst_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (cgst_amount >= 0),
  sgst_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (sgst_amount >= 0),
  grand_total numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (grand_total >= 0),
  gstin_snapshot text,
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'void')),
  payment_method text CHECK (payment_method IS NULL OR payment_method IN ('cash', 'counter_upi', 'counter_card')),
  paid_at timestamptz,
  closed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, bill_number)
);

CREATE INDEX idx_bills_restaurant_created ON public.bills (restaurant_id, created_at DESC);

CREATE TRIGGER trg_bills_updated_at
  BEFORE UPDATE ON public.bills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 20. BILL_ITEMS (Frozen line items for printed/PDF receipt)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  bill_id uuid NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  order_item_id uuid REFERENCES public.order_items(id) ON DELETE SET NULL,
  item_label text NOT NULL,
  unit_price numeric(10, 2) NOT NULL CHECK (unit_price >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total numeric(10, 2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_bill_items_bill ON public.bill_items (bill_id);
CREATE INDEX idx_bill_items_restaurant ON public.bill_items (restaurant_id);

-- ----------------------------------------------------------------------------
-- 21. WAITER_CALLS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.waiter_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  call_type text NOT NULL DEFAULT 'assistance' CHECK (call_type IN ('assistance', 'water', 'bill')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_waiter_calls_restaurant_status ON public.waiter_calls (restaurant_id, status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 22. NOTIFICATIONS (Live alerts targeted to staff roles/users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  target_role text CHECK (target_role IS NULL OR target_role IN ('owner', 'cashier', 'waiter', 'kitchen')),
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new_order', 'order_needs_check', 'otp_required', 'order_ready', 'waiter_call', 'bill_requested')),
  title text NOT NULL,
  body text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_restaurant_unread ON public.notifications (restaurant_id, target_role, is_read, created_at DESC);

-- ----------------------------------------------------------------------------
-- 23. AUDIT_LOGS (Immutable platform & restaurant accountability log)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_restaurant ON public.audit_logs (restaurant_id, created_at DESC);
CREATE INDEX idx_audit_logs_created ON public.audit_logs (created_at DESC);

-- ----------------------------------------------------------------------------
-- 24. SECURITY_EVENTS (Anti-fraud logs: GPS scores, OTP fails, overrides, blocks)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_session_id uuid REFERENCES public.table_sessions(id) ON DELETE SET NULL,
  device_session_id uuid REFERENCES public.device_sessions(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'otp_generated', 'otp_failed', 'otp_verified',
    'risk_evaluated', 'staff_override',
    'rate_limit_hit', 'device_blocked', 'table_disabled', 'suspicious_request'
  )),
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'high')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_security_events_restaurant ON public.security_events (restaurant_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 25. SUPABASE REALTIME PUBLICATION (Live updates for operational tables)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'orders',
    'table_sessions',
    'waiter_calls',
    'notifications',
    'restaurant_tables',
    'bills'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 26. STORAGE BUCKET FOR MENU & LOGO IMAGES (Max 2 MB, safe image types only)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'menu-images',
  'menu-images',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;