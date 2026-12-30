-- ============================================================================
-- MISTI AGENCY — MIGRATION 0016: PHASE 3 CURRENCIES, SUBSCRIPTIONS & GATEWAYS
-- ============================================================================

-- 1. GLOBAL CURRENCIES (ISO 4217)
CREATE TABLE IF NOT EXISTS public.currencies (
  currency_code text PRIMARY KEY,
  currency_name text NOT NULL,
  symbol text NOT NULL,
  decimal_places integer NOT NULL DEFAULT 2 CHECK (decimal_places >= 0 AND decimal_places <= 4),
  thousand_separator text NOT NULL DEFAULT ',',
  decimal_separator text NOT NULL DEFAULT '.',
  symbol_position text NOT NULL DEFAULT 'before' CHECK (symbol_position IN ('before', 'after')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.currencies (currency_code, currency_name, symbol, decimal_places, thousand_separator, decimal_separator, symbol_position)
VALUES
  ('INR', 'Indian Rupee', '₹', 2, ',', '.', 'before'),
  ('USD', 'US Dollar', '$', 2, ',', '.', 'before'),
  ('EUR', 'Euro', '€', 2, '.', ',', 'before'),
  ('GBP', 'British Pound', '£', 2, ',', '.', 'before'),
  ('AED', 'UAE Dirham', 'AED ', 2, ',', '.', 'before'),
  ('RUB', 'Russian Ruble', '₽', 2, ' ', ',', 'after'),
  ('CAD', 'Canadian Dollar', 'C$', 2, ',', '.', 'before'),
  ('AUD', 'Australian Dollar', 'A$', 2, ',', '.', 'before'),
  ('JPY', 'Japanese Yen', '¥', 0, ',', '.', 'before'),
  ('CNY', 'Chinese Yuan', '¥', 2, ',', '.', 'before'),
  ('SGD', 'Singapore Dollar', 'S$', 2, ',', '.', 'before'),
  ('SAR', 'Saudi Riyal', 'SAR ', 2, ',', '.', 'before'),
  ('BRL', 'Brazilian Real', 'R$', 2, '.', ',', 'before'),
  ('ZAR', 'South African Rand', 'R', 2, ',', '.', 'before')
ON CONFLICT (currency_code) DO NOTHING;

-- 2. GLOBAL COUNTRIES TABLE
CREATE TABLE IF NOT EXISTS public.countries (
  country_code text PRIMARY KEY,
  country_name text NOT NULL,
  calling_code text NOT NULL DEFAULT '+1',
  default_currency_code text NOT NULL REFERENCES public.currencies(currency_code),
  default_timezone text NOT NULL DEFAULT 'UTC',
  default_language text NOT NULL DEFAULT 'en',
  default_tax_label text NOT NULL DEFAULT 'VAT',
  default_tax_id_label text NOT NULL DEFAULT 'Tax ID',
  default_tax_percent numeric(5,2) NOT NULL DEFAULT 0,
  recommended_gateway text NOT NULL DEFAULT 'stripe',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.countries (
  country_code, country_name, calling_code, default_currency_code,
  default_timezone, default_language, default_tax_label, default_tax_id_label,
  default_tax_percent, recommended_gateway
)
VALUES
  ('IN', 'India', '+91', 'INR', 'Asia/Kolkata', 'en', 'GST', 'GSTIN', 5.00, 'razorpay'),
  ('US', 'United States', '+1', 'USD', 'America/New_York', 'en', 'Sales Tax', 'EIN / Tax ID', 8.25, 'stripe'),
  ('RU', 'Russia', '+7', 'RUB', 'Europe/Moscow', 'ru', 'VAT', 'INN', 20.00, 'adyen'),
  ('GB', 'United Kingdom', '+44', 'GBP', 'Europe/London', 'en', 'VAT', 'VAT Reg No.', 20.00, 'stripe'),
  ('AE', 'United Arab Emirates', '+971', 'AED', 'Asia/Dubai', 'ar', 'VAT', 'TRN', 5.00, 'stripe'),
  ('CA', 'Canada', '+1', 'CAD', 'America/Toronto', 'en', 'GST/HST', 'BN / GST No.', 5.00, 'stripe'),
  ('AU', 'Australia', '+61', 'AUD', 'Australia/Sydney', 'en', 'GST', 'ABN', 10.00, 'stripe'),
  ('DE', 'Germany', '+49', 'EUR', 'Europe/Berlin', 'de', 'VAT (MwSt)', 'USt-IdNr.', 19.00, 'stripe'),
  ('FR', 'France', '+33', 'EUR', 'Europe/Paris', 'fr', 'VAT (TVA)', 'TVA No.', 10.00, 'stripe'),
  ('JP', 'Japan', '+81', 'JPY', 'Asia/Tokyo', 'ja', 'Consumption Tax', 'Invoice Reg No.', 10.00, 'stripe'),
  ('CN', 'China', '+86', 'CNY', 'Asia/Shanghai', 'zh', 'VAT', 'USCC', 6.00, 'adyen'),
  ('SG', 'Singapore', '+65', 'SGD', 'Asia/Singapore', 'en', 'GST', 'GST Reg No.', 9.00, 'stripe'),
  ('SA', 'Saudi Arabia', '+966', 'SAR', 'Asia/Riyadh', 'ar', 'VAT', 'VAT No.', 15.00, 'stripe'),
  ('BR', 'Brazil', '+55', 'BRL', 'America/Sao_Paulo', 'pt', 'ICMS / ISS', 'CNPJ', 12.00, 'stripe'),
  ('ZA', 'South Africa', '+27', 'ZAR', 'Africa/Johannesburg', 'en', 'VAT', 'VAT No.', 15.00, 'paypal')
ON CONFLICT (country_code) DO NOTHING;

-- 3. EXCHANGE RATES & HISTORY (BASE USD OR ANY CURRENCY, NEVER FLOATING POINT)
CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  base_currency text NOT NULL REFERENCES public.currencies(currency_code),
  target_currency text NOT NULL REFERENCES public.currencies(currency_code),
  rate numeric(18,6) NOT NULL CHECK (rate > 0),
  source text NOT NULL DEFAULT 'manual_override' CHECK (source IN ('auto_api', 'manual_override')),
  notes text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  effective_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_exchange_rates_pair
  ON public.exchange_rates (base_currency, target_currency, effective_at DESC);

-- 4. RESTAURANT CURRENCY CHANGE HISTORY (HISTORICAL ORDERS/BILLS NEVER MUTATED)
CREATE TABLE IF NOT EXISTS public.currency_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  previous_currency text NOT NULL,
  new_currency text NOT NULL,
  previous_country text,
  new_country text,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_currency_change_rest
  ON public.currency_change_history (restaurant_id, created_at DESC);

-- 5. SYSTEM SETTINGS (SUPER ADMIN REPORTING CURRENCY & PLATFORM CONFIG)
CREATE TABLE IF NOT EXISTS public.system_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.system_settings (setting_key, setting_value)
VALUES (
  'reporting_currency',
  '{"currencyCode": "USD", "symbol": "$"}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

-- 6. SUBSCRIPTION PLANS (COUNTRY & CURRENCY PRICING)
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('free_trial', 'monthly', 'yearly', 'custom')),
  base_currency text NOT NULL DEFAULT 'USD' REFERENCES public.currencies(currency_code),
  base_price_minor integer NOT NULL DEFAULT 0 CHECK (base_price_minor >= 0),
  country_pricing jsonb NOT NULL DEFAULT '{}'::jsonb,
  trial_days integer NOT NULL DEFAULT 0,
  max_branches integer NOT NULL DEFAULT 1,
  max_tables integer NOT NULL DEFAULT 30,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.subscription_plans (
  plan_code, name, description, billing_cycle, base_currency, base_price_minor,
  country_pricing, trial_days, max_branches, max_tables, features
)
VALUES
  (
    'free_trial_14',
    '14-Day Free Trial',
    'Full QR ordering, KDS & billing trial for new restaurants',
    'free_trial',
    'USD',
    0,
    '{"IN":{"currency":"INR","price_minor":0},"US":{"currency":"USD","price_minor":0},"AE":{"currency":"AED","price_minor":0}}'::jsonb,
    14,
    1,
    25,
    '["QR Menu (52+ Languages)","Live Cashier/Kitchen/Waiter Boards","Table Billing & Thermal Receipts"]'::jsonb
  ),
  (
    'starter_monthly',
    'Starter Monthly',
    'Single-branch cafe & restaurant monthly SaaS subscription',
    'monthly',
    'USD',
    2900,
    '{"IN":{"currency":"INR","price_minor":149900},"US":{"currency":"USD","price_minor":2900},"GB":{"currency":"GBP","price_minor":2500},"AE":{"currency":"AED","price_minor":11000}}'::jsonb,
    0,
    1,
    40,
    '["Unlimited QR Orders","BYOK Payment Gateway (0% Food Commission)","Excel Menu Sync","Thermal & PDF Bills"]'::jsonb
  ),
  (
    'growth_yearly',
    'Growth Annual (Save 20%)',
    'Multi-branch restaurant annual SaaS plan with priority support',
    'yearly',
    'USD',
    27900,
    '{"IN":{"currency":"INR","price_minor":1499900},"US":{"currency":"USD","price_minor":27900},"GB":{"currency":"GBP","price_minor":22900},"AE":{"currency":"AED","price_minor":104900}}'::jsonb,
    0,
    5,
    200,
    '["Up to 5 Branches","Custom Branded QR Studio","Owner Self-Exports","Priority Support"]'::jsonb
  )
ON CONFLICT (plan_code) DO NOTHING;

-- 7. SUBSCRIPTION COUPONS & DISCOUNTS
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value numeric(10,2) NOT NULL CHECK (discount_value > 0),
  currency_code text REFERENCES public.currencies(currency_code),
  country_codes text[] NOT NULL DEFAULT '{}',
  max_redemptions integer,
  redemption_count integer NOT NULL DEFAULT 0,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. EXTEND SUBSCRIPTIONS & SUBSCRIPTION PAYMENTS SAFELY
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS plan_id uuid REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text,
  ADD COLUMN IF NOT EXISTS discount_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS auto_renew boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS agreement_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_reason text;

ALTER TABLE public.subscription_payments
  ADD COLUMN IF NOT EXISTS subtotal_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_label text DEFAULT 'GST',
  ADD COLUMN IF NOT EXISTS tax_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS refunded_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  ADD COLUMN IF NOT EXISTS notes text;

CREATE SEQUENCE IF NOT EXISTS public.sub_invoice_seq START 1;

CREATE TABLE IF NOT EXISTS public.subscription_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('created', 'upgraded', 'downgraded', 'renewed', 'grace_period', 'cancelled', 'suspended', 'expired')),
  previous_plan text,
  new_plan text,
  currency_code text,
  price_minor integer,
  notes text,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sub_history_rest
  ON public.subscription_history (restaurant_id, created_at DESC);

-- 9. DOMAIN A: MISTI AGENCY SUBSCRIPTION PAYMENT GATEWAYS (SEPARATE FROM RESTAURANT GATEWAYS)
CREATE TABLE IF NOT EXISTS public.platform_payment_gateways (
  provider text PRIMARY KEY CHECK (provider IN ('stripe', 'razorpay', 'paypal', 'adyen')),
  display_name text NOT NULL,
  supported_regions text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'test' CHECK (mode IN ('test', 'live')),
  public_key text,
  secret_key_enc text,
  webhook_secret_enc text,
  connection_status text NOT NULL DEFAULT 'pending_credentials' CHECK (connection_status IN ('pending_credentials', 'configured', 'verified', 'error')),
  last_verified_at timestamptz,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_payment_gateways (provider, display_name, supported_regions)
VALUES
  ('stripe', 'Stripe (Global SaaS Billing)', 'US, UK, EU, UAE, CA, AU, SG, JP'),
  ('razorpay', 'Razorpay (India SaaS Billing)', 'India (INR Subscriptions & UPI AutoPay)'),
  ('paypal', 'PayPal (International SaaS)', '200+ Countries & Multi-Currency'),
  ('adyen', 'Adyen (Enterprise Global)', 'Global Enterprise Acquiring')
ON CONFLICT (provider) DO NOTHING;

-- 10. ENABLE RLS ON NEW TABLES
ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.currency_change_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_payment_gateways ENABLE ROW LEVEL SECURITY;
