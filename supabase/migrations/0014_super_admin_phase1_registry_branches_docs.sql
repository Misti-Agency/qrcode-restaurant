-- ============================================================================
-- MISTI AGENCY — MIGRATION 0014: PHASE 1 GLOBAL REGISTRY, BRANCHES & DOCS
-- ============================================================================

-- 1. PERMANENT SEQUENTIAL IDS (MST-REST-000001, MST-BR-000001)
CREATE SEQUENCE IF NOT EXISTS public.restaurant_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.branch_code_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_restaurant_code()
RETURNS trigger AS $$
BEGIN
  IF NEW.restaurant_code IS NULL OR btrim(NEW.restaurant_code) = '' THEN
    NEW.restaurant_code := 'MST-REST-' || lpad(nextval('public.restaurant_code_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.generate_branch_code()
RETURNS trigger AS $$
BEGIN
  IF NEW.branch_code IS NULL OR btrim(NEW.branch_code) = '' THEN
    NEW.branch_code := 'MST-BR-' || lpad(nextval('public.branch_code_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. EXTEND RESTAURANTS TABLE WITH ENTERPRISE BUSINESS & LOCATION FIELDS
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS restaurant_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS legal_business_name text,
  ADD COLUMN IF NOT EXISTS business_type text DEFAULT 'restaurant',
  ADD COLUMN IF NOT EXISTS category_description text,
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS cover_image_url text,
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS registration_number text,
  ADD COLUMN IF NOT EXISTS establishment_year integer,
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'IN',
  ADD COLUMN IF NOT EXISTS state_province text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS date_format text NOT NULL DEFAULT 'DD/MM/YYYY',
  ADD COLUMN IF NOT EXISTS time_format text NOT NULL DEFAULT '12h',
  ADD COLUMN IF NOT EXISTS activated_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS closure_reason text;

-- Relax & expand restaurant status check safely
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.restaurants'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.restaurants DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_status_enterprise_check
  CHECK (status IN ('active', 'inactive', 'suspended', 'closed', 'trial', 'pending_approval'));

DROP TRIGGER IF EXISTS trg_restaurants_code ON public.restaurants;
CREATE TRIGGER trg_restaurants_code
  BEFORE INSERT ON public.restaurants
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_restaurant_code();

-- Backfill permanent MST-REST-XXXXXX codes on existing restaurants
UPDATE public.restaurants
SET
  restaurant_code = 'MST-REST-' || lpad(nextval('public.restaurant_code_seq')::text, 6, '0'),
  activated_at = COALESCE(activated_at, created_at)
WHERE restaurant_code IS NULL;

-- 3. RESTAURANT OWNERS METADATA TABLE (EXTENDS EXISTING PROFILES)
CREATE TABLE IF NOT EXISTS public.restaurant_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  designation text DEFAULT 'Owner',
  email text,
  mobile_number text,
  whatsapp_number text,
  country_calling_code text DEFAULT '+91',
  alternative_contact text,
  preferred_contact_method text DEFAULT 'whatsapp',
  preferred_language text DEFAULT 'en',
  email_verified boolean NOT NULL DEFAULT false,
  phone_verified boolean NOT NULL DEFAULT false,
  must_change_password boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Backfill owner records for existing restaurants
INSERT INTO public.restaurant_owners (restaurant_id, profile_id, full_name, email)
SELECT DISTINCT ON (rm.restaurant_id)
  rm.restaurant_id,
  rm.user_id,
  COALESCE(p.full_name, 'Restaurant Owner'),
  p.email
FROM public.restaurant_members rm
LEFT JOIN public.profiles p ON p.id = rm.user_id
WHERE rm.role_code = 'owner'
ORDER BY rm.restaurant_id, rm.created_at ASC
ON CONFLICT (restaurant_id) DO NOTHING;

-- 4. RESTAURANT BRANCHES TABLE
CREATE TABLE IF NOT EXISTS public.restaurant_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_code text UNIQUE,
  branch_name text NOT NULL,
  address text,
  city text,
  state_province text,
  country_code text NOT NULL DEFAULT 'IN',
  postal_code text,
  contact_phone text,
  manager_name text,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  opening_hours text DEFAULT '10:00 AM - 11:00 PM',
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

DROP TRIGGER IF EXISTS trg_branches_code ON public.restaurant_branches;
CREATE TRIGGER trg_branches_code
  BEFORE INSERT ON public.restaurant_branches
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_branch_code();

CREATE INDEX IF NOT EXISTS idx_branches_rest ON public.restaurant_branches (restaurant_id, status);

-- Backfill primary branch for existing restaurants
INSERT INTO public.restaurant_branches (
  restaurant_id, branch_name, address, country_code, contact_phone, is_primary, status
)
SELECT
  r.id,
  'Main Branch',
  r.address,
  COALESCE(r.country_code, 'IN'),
  r.phone,
  true,
  CASE WHEN r.status = 'closed' THEN 'closed' ELSE 'active' END
FROM public.restaurants r
WHERE NOT EXISTS (
  SELECT 1 FROM public.restaurant_branches b WHERE b.restaurant_id = r.id
);

-- 5. REGISTRATION DOCUMENTS TABLE
CREATE TABLE IF NOT EXISTS public.restaurant_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN (
    'business_registration',
    'tax_registration',
    'gst_certificate',
    'vat_certificate',
    'business_license',
    'owner_verification',
    'other'
  )),
  document_label text,
  document_number text,
  file_path text,
  file_name text,
  expiry_date date,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  notes text,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_docs_rest ON public.restaurant_documents (restaurant_id, uploaded_at DESC);

-- 6. REGISTRATION WIZARD DRAFTS TABLE (INCOMPLETE REGISTRATIONS)
CREATE TABLE IF NOT EXISTS public.restaurant_registration_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'super_admin' CHECK (source IN ('super_admin', 'self_registration')),
  draft_name text,
  current_step integer NOT NULL DEFAULT 1,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'converted', 'discarded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. SUBSCRIPTIONS & SUBSCRIPTION PAYMENTS FOUNDATION (SEPARATE FROM RESTAURANT FOOD REVENUE)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  plan_code text NOT NULL DEFAULT 'trial' CHECK (plan_code IN ('free_trial', 'monthly', 'yearly', 'custom')),
  plan_name text NOT NULL DEFAULT 'Free Trial',
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('trial', 'monthly', 'yearly', 'custom')),
  billing_currency text NOT NULL DEFAULT 'INR',
  price_minor integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'cancelled', 'expired', 'suspended')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz,
  grace_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_rest ON public.subscriptions (restaurant_id, status);

CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  invoice_number text UNIQUE,
  currency_code text NOT NULL DEFAULT 'INR',
  amount_minor integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  gateway_provider text,
  gateway_reference text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sub_payments_status ON public.subscription_payments (status, created_at DESC);

-- 8. EXPAND PAYMENT GATEWAY OPTIONS (STRIPE, RAZORPAY, PAYPAL, ADYEN, NONE)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.restaurant_settings'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%payment_gateway%'
  LOOP
    EXECUTE format('ALTER TABLE public.restaurant_settings DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.restaurant_settings
  ADD CONSTRAINT restaurant_settings_payment_gateway_check
  CHECK (payment_gateway IN ('none', 'razorpay', 'stripe', 'paypal', 'adyen'));

-- 9. ENABLE RLS ON NEW TABLES (SERVICE ROLE / SUPER ADMIN ACCESS)
ALTER TABLE public.restaurant_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_registration_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

-- 10. PRIVATE STORAGE BUCKET FOR RESTAURANT REGISTRATION DOCUMENTS
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-docs', 'restaurant-docs', false)
ON CONFLICT (id) DO NOTHING;
