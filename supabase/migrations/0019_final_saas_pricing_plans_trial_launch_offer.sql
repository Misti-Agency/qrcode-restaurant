-- ============================================================================
-- MISTI AGENCY — MIGRATION 0019: OFFICIAL 4-TIER QR SAAS PRICING & PUBLIC API
-- ============================================================================

-- 1. EXTEND EXISTING subscription_plans (ZERO DUPLICATE TABLES)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.subscription_plans'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%billing_cycle%'
  LOOP
    EXECUTE format('ALTER TABLE public.subscription_plans DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.subscription_plans
  ADD CONSTRAINT subscription_plans_billing_cycle_check
  CHECK (billing_cycle IN ('free_trial', 'monthly', 'yearly', 'hybrid', 'custom'));

-- Allow NULL for unlimited branches / tables / staff
ALTER TABLE public.subscription_plans
  ALTER COLUMN max_branches DROP NOT NULL,
  ALTER COLUMN max_tables DROP NOT NULL;

ALTER TABLE public.subscription_plans
  ADD COLUMN IF NOT EXISTS monthly_price_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS yearly_price_minor integer,
  ADD COLUMN IF NOT EXISTS max_staff integer,
  ADD COLUMN IF NOT EXISTS is_most_popular boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_publicly_visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_custom_pricing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS feature_flags jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Relax subscriptions.plan_code check so any DB plan_code ('starter','growth','pro','enterprise',custom) works
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.subscriptions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%plan_code%'
  LOOP
    EXECUTE format('ALTER TABLE public.subscriptions DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

-- Archive earlier Phase 3 placeholder seed plans cleanly (never delete to preserve FKs)
UPDATE public.subscription_plans
SET is_archived = true, is_active = false, is_publicly_visible = false
WHERE plan_code IN ('free_trial_14', 'starter_monthly', 'growth_yearly');

-- 2. SEED OFFICIAL 4 MISTI AGENCY QR SAAS PLANS (100% EDITABLE FROM SUPER ADMIN)
INSERT INTO public.subscription_plans (
  plan_code, name, description, billing_cycle,
  base_currency, base_price_minor, monthly_price_minor, yearly_price_minor,
  country_pricing, trial_days, max_branches, max_tables, max_staff,
  is_most_popular, is_publicly_visible, is_custom_pricing, is_archived,
  display_order, features, feature_flags, is_active
)
VALUES
  (
    'starter',
    'Starter Plan',
    'Essential QR ordering & live kitchen dashboard for small cafes and single-outlet restaurants.',
    'hybrid',
    'INR',
    69900,
    69900,
    699000,
    '{
      "IN": {"currency": "INR", "monthly_minor": 69900, "yearly_minor": 699000, "is_custom": false},
      "US": {"currency": "USD", "monthly_minor": 1900, "yearly_minor": 19000, "is_custom": false},
      "GB": {"currency": "GBP", "monthly_minor": 1500, "yearly_minor": 15000, "is_custom": false},
      "RU": {"currency": "RUB", "monthly_minor": 179000, "yearly_minor": 1790000, "is_custom": false},
      "AE": {"currency": "AED", "monthly_minor": 6900, "yearly_minor": 69000, "is_custom": false},
      "CA": {"currency": "CAD", "monthly_minor": 2500, "yearly_minor": 25000, "is_custom": false},
      "AU": {"currency": "AUD", "monthly_minor": 2900, "yearly_minor": 29000, "is_custom": false}
    }'::jsonb,
    14,
    1,
    15,
    1,
    false,
    true,
    false,
    false,
    1,
    '[
      "1 Restaurant Branch",
      "Maximum 15 Tables / QR Codes",
      "Digital Menu Management",
      "QR Code Ordering",
      "Live Order Dashboard",
      "Basic Kitchen Order Management",
      "Basic Sales Reports",
      "1 Owner Account"
    ]'::jsonb,
    '{
      "digital_menu": true,
      "qr_ordering": true,
      "kds": false,
      "billing_invoices": false,
      "staff_roles": false,
      "data_export": false,
      "customer_management": false,
      "advanced_analytics": false,
      "multi_branch": false,
      "priority_support": false
    }'::jsonb,
    true
  ),
  (
    'growth',
    'Growth Plan',
    'Complete QR ordering, KDS, billing, staff roles & exports for busy restaurants.',
    'hybrid',
    'INR',
    149900,
    149900,
    1499000,
    '{
      "IN": {"currency": "INR", "monthly_minor": 149900, "yearly_minor": 1499000, "is_custom": false},
      "US": {"currency": "USD", "monthly_minor": 3900, "yearly_minor": 39000, "is_custom": false},
      "GB": {"currency": "GBP", "monthly_minor": 3200, "yearly_minor": 32000, "is_custom": false},
      "RU": {"currency": "RUB", "monthly_minor": 359000, "yearly_minor": 3590000, "is_custom": false},
      "AE": {"currency": "AED", "monthly_minor": 14500, "yearly_minor": 145000, "is_custom": false},
      "CA": {"currency": "CAD", "monthly_minor": 5200, "yearly_minor": 52000, "is_custom": false},
      "AU": {"currency": "AUD", "monthly_minor": 5900, "yearly_minor": 59000, "is_custom": false}
    }'::jsonb,
    14,
    1,
    NULL,
    NULL,
    true,
    true,
    false,
    false,
    2,
    '[
      "1 Restaurant Branch",
      "Unlimited Tables / QR Codes",
      "Digital Menu Management",
      "QR Code Ordering",
      "Kitchen KOT/KDS Management",
      "Billing and Invoice Management",
      "Staff Accounts and Roles",
      "Advanced Sales Reports",
      "Complete Order History",
      "Data Export",
      "Priority Support"
    ]'::jsonb,
    '{
      "digital_menu": true,
      "qr_ordering": true,
      "kds": true,
      "billing_invoices": true,
      "staff_roles": true,
      "data_export": true,
      "customer_management": false,
      "advanced_analytics": false,
      "multi_branch": false,
      "priority_support": true
    }'::jsonb,
    true
  ),
  (
    'pro',
    'Pro Plan',
    'Advanced menu, kitchen, customer CRM, granular staff permissions & detailed business intelligence.',
    'hybrid',
    'INR',
    249900,
    249900,
    2499000,
    '{
      "IN": {"currency": "INR", "monthly_minor": 249900, "yearly_minor": 2499000, "is_custom": false},
      "US": {"currency": "USD", "monthly_minor": 6900, "yearly_minor": 69000, "is_custom": false},
      "GB": {"currency": "GBP", "monthly_minor": 5500, "yearly_minor": 55000, "is_custom": false},
      "RU": {"currency": "RUB", "monthly_minor": 629000, "yearly_minor": 6290000, "is_custom": false},
      "AE": {"currency": "AED", "monthly_minor": 24900, "yearly_minor": 249000, "is_custom": false},
      "CA": {"currency": "CAD", "monthly_minor": 9200, "yearly_minor": 92000, "is_custom": false},
      "AU": {"currency": "AUD", "monthly_minor": 9900, "yearly_minor": 99000, "is_custom": false}
    }'::jsonb,
    14,
    1,
    NULL,
    NULL,
    false,
    true,
    false,
    false,
    3,
    '[
      "1 Restaurant Branch",
      "Unlimited Tables / QR Codes",
      "Advanced Menu Management",
      "Advanced Kitchen Management",
      "Billing and Invoice Management",
      "Customer Management",
      "Advanced Analytics",
      "Staff Permissions Management",
      "Detailed Business Reports",
      "Advanced Data Export",
      "Priority Support"
    ]'::jsonb,
    '{
      "digital_menu": true,
      "qr_ordering": true,
      "kds": true,
      "billing_invoices": true,
      "staff_roles": true,
      "data_export": true,
      "customer_management": true,
      "advanced_analytics": true,
      "multi_branch": false,
      "priority_support": true
    }'::jsonb,
    true
  ),
  (
    'enterprise',
    'Enterprise Plan',
    'Multi-branch restaurant chains with centralized menu control, branch-wise reports & dedicated support.',
    'custom',
    'INR',
    499900,
    499900,
    NULL,
    '{
      "IN": {"currency": "INR", "monthly_minor": 499900, "yearly_minor": null, "is_custom": true},
      "US": {"currency": "USD", "monthly_minor": 0, "yearly_minor": null, "is_custom": true},
      "GB": {"currency": "GBP", "monthly_minor": 0, "yearly_minor": null, "is_custom": true},
      "RU": {"currency": "RUB", "monthly_minor": 0, "yearly_minor": null, "is_custom": true},
      "AE": {"currency": "AED", "monthly_minor": 0, "yearly_minor": null, "is_custom": true},
      "CA": {"currency": "CAD", "monthly_minor": 0, "yearly_minor": null, "is_custom": true},
      "AU": {"currency": "AUD", "monthly_minor": 0, "yearly_minor": null, "is_custom": true}
    }'::jsonb,
    14,
    NULL,
    NULL,
    NULL,
    false,
    true,
    true,
    false,
    4,
    '[
      "Multiple Restaurant Branches",
      "Centralized Dashboard",
      "Branch-wise Reports",
      "Central Menu Management",
      "Advanced Staff Access Control",
      "Custom Integrations",
      "Advanced Analytics",
      "Dedicated Support",
      "Custom Business Requirements"
    ]'::jsonb,
    '{
      "digital_menu": true,
      "qr_ordering": true,
      "kds": true,
      "billing_invoices": true,
      "staff_roles": true,
      "data_export": true,
      "customer_management": true,
      "advanced_analytics": true,
      "multi_branch": true,
      "priority_support": true,
      "dedicated_support": true
    }'::jsonb,
    true
  )
ON CONFLICT (plan_code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  billing_cycle = EXCLUDED.billing_cycle,
  base_currency = EXCLUDED.base_currency,
  base_price_minor = EXCLUDED.base_price_minor,
  monthly_price_minor = EXCLUDED.monthly_price_minor,
  yearly_price_minor = EXCLUDED.yearly_price_minor,
  country_pricing = EXCLUDED.country_pricing,
  max_branches = EXCLUDED.max_branches,
  max_tables = EXCLUDED.max_tables,
  max_staff = EXCLUDED.max_staff,
  is_most_popular = EXCLUDED.is_most_popular,
  is_publicly_visible = EXCLUDED.is_publicly_visible,
  is_custom_pricing = EXCLUDED.is_custom_pricing,
  is_archived = false,
  display_order = EXCLUDED.display_order,
  features = EXCLUDED.features,
  feature_flags = EXCLUDED.feature_flags,
  is_active = true,
  updated_at = now();

-- 3. PRICING & PLAN CHANGE AUDIT HISTORY (NEVER MUTATES HISTORICAL PAID INVOICES)
CREATE TABLE IF NOT EXISTS public.subscription_plan_price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
  plan_code text NOT NULL,
  previous_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_plan_price_history_plan
  ON public.subscription_plan_price_history (plan_id, created_at DESC);

-- 4. FREE TRIAL POLICY IN system_settings (EDITABLE BY SUPER ADMIN)
INSERT INTO public.system_settings (setting_key, setting_value)
VALUES (
  'trial_policy',
  '{
    "enabled": true,
    "trialDays": 14,
    "trialPlanCode": "growth",
    "creditCardRequired": false,
    "autoChargeAfterExpiry": false,
    "eligibility": "new_restaurants_only"
  }'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

-- 5. EXTEND COUPONS + SEED OFFICIAL LAUNCH OFFER (FIRST 20 RESTAURANTS - 20% OFF FIRST YEAR)
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS campaign_name text,
  ADD COLUMN IF NOT EXISTS applies_to_cycle text NOT NULL DEFAULT 'any'
    CHECK (applies_to_cycle IN ('any', 'monthly', 'yearly')),
  ADD COLUMN IF NOT EXISTS is_public_offer boolean NOT NULL DEFAULT false;

INSERT INTO public.coupons (
  code, campaign_name, description, discount_type, discount_value,
  applies_to_cycle, max_redemptions, is_public_offer, is_active
)
VALUES (
  'LAUNCH20',
  'First 20 Restaurants - 20% OFF',
  '20% discount on the first year for the first 20 eligible restaurants.',
  'percent',
  20,
  'yearly',
  20,
  true,
  true
)
ON CONFLICT (code) DO UPDATE SET
  campaign_name = EXCLUDED.campaign_name,
  description = EXCLUDED.description,
  applies_to_cycle = EXCLUDED.applies_to_cycle,
  max_redemptions = EXCLUDED.max_redemptions,
  is_public_offer = true;

-- 6. COUPON USAGE & DISCOUNT HISTORY TABLE
CREATE TABLE IF NOT EXISTS public.coupon_usage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code text NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  currency_code text NOT NULL DEFAULT 'INR',
  original_minor integer NOT NULL DEFAULT 0,
  discount_minor integer NOT NULL DEFAULT 0,
  final_minor integer NOT NULL DEFAULT 0,
  applied_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coupon_usage_code
  ON public.coupon_usage_history (coupon_code, created_at DESC);

ALTER TABLE public.subscription_plan_price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_usage_history ENABLE ROW LEVEL SECURITY;
