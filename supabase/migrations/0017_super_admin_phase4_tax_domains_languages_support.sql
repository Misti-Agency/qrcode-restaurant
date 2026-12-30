-- ============================================================================
-- MISTI AGENCY — MIGRATION 0017: PHASE 4 TAX, LANGUAGES, DOMAINS & SUPPORT CRM
-- ============================================================================

-- 1. EXTEND RESTAURANT SETTINGS: TAX INCLUSIVE/EXCLUSIVE, STATE TAX, INVOICE PREFIX & WHITE-LABEL
ALTER TABLE public.restaurant_settings
  ADD COLUMN IF NOT EXISTS tax_pricing_mode text NOT NULL DEFAULT 'exclusive'
    CHECK (tax_pricing_mode IN ('exclusive', 'inclusive')),
  ADD COLUMN IF NOT EXISTS state_tax_label text,
  ADD COLUMN IF NOT EXISTS state_tax_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoice_prefix text NOT NULL DEFAULT 'INV',
  ADD COLUMN IF NOT EXISTS white_label_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_brand_name text,
  ADD COLUMN IF NOT EXISTS theme_mode text NOT NULL DEFAULT 'light'
    CHECK (theme_mode IN ('light', 'dark', 'warm', 'modern'));

-- 2. TAX RECORDS & FILING HISTORY (STRICT SEPARATION: RESTAURANT ORDER TAX VS MISTI SUBSCRIPTION TAX)
CREATE TABLE IF NOT EXISTS public.tax_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_domain text NOT NULL CHECK (tax_domain IN ('restaurant_order_tax', 'misti_subscription_tax')),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  country_code text NOT NULL DEFAULT 'IN',
  tax_label text NOT NULL DEFAULT 'GST',
  tax_registration_number text,
  currency_code text NOT NULL DEFAULT 'INR',
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  period_start date NOT NULL,
  period_end date NOT NULL,
  filing_status text NOT NULL DEFAULT 'recorded' CHECK (filing_status IN ('recorded', 'filed', 'verified', 'amended')),
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tax_records_domain
  ON public.tax_records (tax_domain, period_end DESC);

-- 3. PLATFORM LANGUAGES REGISTRY (12+ INTERNATIONAL LANGUAGES + ARABIC RTL)
CREATE TABLE IF NOT EXISTS public.platform_languages (
  lang_code text PRIMARY KEY,
  lang_name text NOT NULL,
  native_name text NOT NULL,
  is_rtl boolean NOT NULL DEFAULT false,
  is_enabled boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_languages (lang_code, lang_name, native_name, is_rtl, is_enabled, is_default)
VALUES
  ('en', 'English', 'English', false, true, true),
  ('gu', 'Gujarati', 'ગુજરાતી', false, true, false),
  ('hi', 'Hindi', 'हिन्दी', false, true, false),
  ('ru', 'Russian', 'Русский', false, true, false),
  ('ar', 'Arabic', 'العربية', true, true, false),
  ('es', 'Spanish', 'Español', false, true, false),
  ('fr', 'French', 'Français', false, true, false),
  ('de', 'German', 'Deutsch', false, true, false),
  ('zh', 'Chinese', '中文', false, true, false),
  ('ja', 'Japanese', '日本語', false, true, false),
  ('pt', 'Portuguese', 'Português', false, true, false),
  ('it', 'Italian', 'Italiano', false, true, false)
ON CONFLICT (lang_code) DO NOTHING;

-- Default Admin Display Timezone & Language in system_settings
INSERT INTO public.system_settings (setting_key, setting_value)
VALUES (
  'admin_locale_preferences',
  '{"timezone": "Asia/Kolkata", "language": "en", "rtl": false}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

-- 4. DOMAINS & WHITE-LABEL MANAGEMENT
CREATE TABLE IF NOT EXISTS public.restaurant_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  domain_type text NOT NULL CHECK (domain_type IN ('subdomain', 'custom_domain')),
  hostname text NOT NULL UNIQUE,
  dns_verification_token text NOT NULL DEFAULT ('misti-verify-' || substr(md5(random()::text), 1, 16)),
  dns_verified boolean NOT NULL DEFAULT false,
  dns_verified_at timestamptz,
  ssl_status text NOT NULL DEFAULT 'pending' CHECK (ssl_status IN ('pending', 'active', 'expired', 'failed')),
  ssl_expires_at timestamptz,
  domain_expires_at timestamptz,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_domains_rest
  ON public.restaurant_domains (restaurant_id, domain_type);

-- Auto-seed default subdomains for existing restaurants
INSERT INTO public.restaurant_domains (
  restaurant_id, domain_type, hostname, dns_verified, dns_verified_at, ssl_status, is_primary, status
)
SELECT
  r.id,
  'subdomain',
  lower(r.slug) || '.mistiorders.com',
  true,
  now(),
  'active',
  true,
  'active'
FROM public.restaurants r
WHERE NOT EXISTS (
  SELECT 1 FROM public.restaurant_domains d
  WHERE d.restaurant_id = r.id AND d.domain_type = 'subdomain'
)
ON CONFLICT (hostname) DO NOTHING;

-- 5. SUPPORT CRM EXTENSION (SLA, ESCALATION, MESSAGES & LOGGED READ-ONLY ACCESS)
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS is_escalated boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS escalated_at timestamptz,
  ADD COLUMN IF NOT EXISTS sla_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS first_response_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_role text DEFAULT 'super_admin';

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name text NOT NULL,
  sender_role text NOT NULL DEFAULT 'super_admin',
  message text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,
  attachment_url text,
  attachment_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_messages_ticket
  ON public.support_messages (ticket_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.support_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_name text NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE SET NULL,
  access_reason text NOT NULL,
  access_mode text NOT NULL DEFAULT 'read_only' CHECK (access_mode = 'read_only'),
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_access_rest
  ON public.support_access_logs (restaurant_id, created_at DESC);

-- 6. NOTIFICATION TEMPLATES (FOR SUPPORT & BILLING ALERTS)
CREATE TABLE IF NOT EXISTS public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL UNIQUE,
  title text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp', 'in_app')),
  language_code text NOT NULL DEFAULT 'en',
  subject text,
  body_template text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.notification_templates (template_key, title, channel, language_code, subject, body_template)
VALUES
  ('subscription_renewal_reminder', 'Subscription Renewal Reminder', 'email', 'en', 'Your Misti Orders plan renews soon', 'Hello {{owner_name}}, your {{plan_name}} subscription for {{restaurant_name}} renews on {{renewal_date}}.'),
  ('support_ticket_resolved', 'Support Ticket Resolved', 'email', 'en', 'Ticket {{ticket_code}} has been resolved', 'Hello {{owner_name}}, your support ticket {{ticket_code}} ({{subject}}) has been resolved by Misti Agency Support.')
ON CONFLICT (template_key) DO NOTHING;

-- 7. ENABLE RLS ON ALL NEW TABLES
ALTER TABLE public.tax_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
