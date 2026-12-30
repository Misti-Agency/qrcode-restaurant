-- ============================================================================
-- MISTI AGENCY — MIGRATION 0018: PHASE 5 RBAC, SECURITY, HEALTH, BACKUPS & CRM
-- ============================================================================

-- 1. 8 ENTERPRISE ADMIN ROLES & GRANULAR PERMISSIONS
CREATE TABLE IF NOT EXISTS public.admin_roles (
  role_code text PRIMARY KEY,
  role_name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.admin_roles (role_code, role_name, description)
VALUES
  ('super_admin', 'Super Admin', 'Full unrestricted global governance across Misti Agency SaaS'),
  ('platform_admin', 'Platform Admin', 'Manages restaurants, onboarding, domains, languages & operations'),
  ('finance_admin', 'Finance Admin', 'Manages Misti Agency subscriptions, invoices, taxes & financial exports'),
  ('support_admin', 'Support Admin', 'Manages support tickets, SLA, and audited read-only restaurant inspection'),
  ('sales_manager', 'Sales Manager', 'Manages leads, referrals, coupons, trials & country promotions'),
  ('technical_admin', 'Technical Admin', 'Manages system health, webhooks, backups, domains & gateway integrations'),
  ('regional_manager', 'Regional Manager', 'Oversees restaurants & operations within assigned country/region'),
  ('read_only_admin', 'Read-Only Admin', 'View-only executive oversight with zero write or delete rights')
ON CONFLICT (role_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.admin_permissions (
  role_code text PRIMARY KEY REFERENCES public.admin_roles(role_code) ON DELETE CASCADE,
  can_view boolean NOT NULL DEFAULT true,
  can_create boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_approve boolean NOT NULL DEFAULT false,
  can_suspend boolean NOT NULL DEFAULT false,
  can_export boolean NOT NULL DEFAULT false,
  can_export_sensitive boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.admin_permissions (
  role_code, can_view, can_create, can_edit, can_approve,
  can_suspend, can_export, can_export_sensitive, can_delete
)
VALUES
  ('super_admin', true, true, true, true, true, true, true, true),
  ('platform_admin', true, true, true, true, true, true, false, false),
  ('finance_admin', true, true, true, true, false, true, true, false),
  ('support_admin', true, true, true, false, false, false, false, false),
  ('sales_manager', true, true, true, false, false, true, false, false),
  ('technical_admin', true, true, true, false, false, true, false, false),
  ('regional_manager', true, true, true, true, false, true, false, false),
  ('read_only_admin', true, false, false, false, false, false, false, false)
ON CONFLICT (role_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_code text NOT NULL REFERENCES public.admin_roles(role_code),
  region_scope text NOT NULL DEFAULT 'GLOBAL',
  two_factor_enforced boolean NOT NULL DEFAULT true,
  two_factor_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Backfill existing Super Admin profiles into admin_users safely
INSERT INTO public.admin_users (profile_id, role_code, region_scope, two_factor_enforced, is_active)
SELECT id, 'super_admin', 'GLOBAL', true, true
FROM public.profiles
WHERE is_super_admin = true
ON CONFLICT (profile_id) DO NOTHING;

-- 2. SECURITY CENTER: LOGIN HISTORY & EXTEND EXISTING SECURITY EVENTS
CREATE TABLE IF NOT EXISTS public.login_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  identifier text,
  actor_role text,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed', 'blocked')),
  ip_address text,
  user_agent text,
  is_suspicious boolean NOT NULL DEFAULT false,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_history_created
  ON public.login_history (created_at DESC);

ALTER TABLE public.security_events
  ADD COLUMN IF NOT EXISTS severity text NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS resolved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS source_ip text,
  ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;

INSERT INTO public.system_settings (setting_key, setting_value)
VALUES
  (
    'security_policy',
    '{"rateLimitPerMinute": 120, "require2faForAdmins": true, "requireExtraAuthForSensitiveExports": true, "sessionTimeoutHours": 12, "maxFailedLogins": 5}'::jsonb
  ),
  (
    'maintenance_mode',
    '{"enabled": false, "message": "Scheduled platform maintenance in progress. We will be back shortly."}'::jsonb
  )
ON CONFLICT (setting_key) DO NOTHING;

-- 3. SYSTEM HEALTH & DEVELOPER CENTER: WEBHOOK LOGS & ERROR LOGS
CREATE TABLE IF NOT EXISTS public.webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  event_type text NOT NULL,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  http_status integer NOT NULL DEFAULT 200,
  signature_verified boolean NOT NULL DEFAULT true,
  processing_ms integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'processed' CHECK (status IN ('processed', 'failed', 'retrying', 'ignored')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_logs_created
  ON public.webhook_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.system_error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  severity text NOT NULL DEFAULT 'error' CHECK (severity IN ('warning', 'error', 'critical')),
  route text NOT NULL,
  message text NOT NULL,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved boolean NOT NULL DEFAULT false,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_system_error_logs_created
  ON public.system_error_logs (created_at DESC);

-- 4. BACKUPS, DATA RETENTION & LAWFUL DELETION REQUESTS
CREATE TABLE IF NOT EXISTS public.backup_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_code text NOT NULL UNIQUE,
  backup_type text NOT NULL CHECK (backup_type IN ('manual', 'automated')),
  scope text NOT NULL DEFAULT 'full_platform',
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('running', 'completed', 'verified', 'failed')),
  encrypted boolean NOT NULL DEFAULT true,
  sha256_checksum text NOT NULL,
  record_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.data_retention_policies (
  policy_key text PRIMARY KEY,
  data_category text NOT NULL,
  retention_days integer NOT NULL CHECK (retention_days >= 30),
  legal_basis text NOT NULL,
  auto_archive boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.data_retention_policies (policy_key, data_category, retention_days, legal_basis, auto_archive)
VALUES
  ('financial_tax_records', 'Orders, Bills, Subscriptions & Tax Invoices', 2920, '8-Year Statutory Tax & Accounting Retention (India GST / Global)', true),
  ('audit_security_logs', 'Tamper-Resistant Audit & Security Logs', 1825, '5-Year Security Compliance & Forensic Integrity', true),
  ('support_tickets', 'Support Tickets & Communications', 1095, '3-Year Customer Support & SLA Dispute Resolution', true),
  ('customer_pii', 'Customer Personal Details (Lawful Billing Info)', 730, '2-Year Privacy Minimization / Subject to Deletion Requests', false),
  ('export_artifacts', 'Generated Export Links & Job Metadata', 365, '1-Year Export Access Governance', true)
ON CONFLICT (policy_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.data_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  request_type text NOT NULL CHECK (request_type IN ('account_closure', 'customer_pii_erasure', 'data_portability_export')),
  requester_email text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'completed', 'rejected')),
  resolution_notes text,
  processed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. MARKETING, GROWTH CRM, LEADS, REFERRALS & ANNOUNCEMENTS
CREATE TABLE IF NOT EXISTS public.restaurant_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_name text NOT NULL,
  contact_name text NOT NULL,
  email text,
  phone text,
  country_code text NOT NULL DEFAULT 'IN',
  city text,
  estimated_branches integer NOT NULL DEFAULT 1,
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'contacted', 'demo_scheduled', 'proposal_sent', 'won', 'lost')),
  source text DEFAULT 'inbound',
  notes text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_code text NOT NULL UNIQUE,
  partner_name text NOT NULL,
  partner_email text,
  partner_type text NOT NULL DEFAULT 'affiliate' CHECK (partner_type IN ('affiliate', 'restaurant_referral', 'agency_partner')),
  country_code text DEFAULT 'GLOBAL',
  reward_percent numeric(5,2) NOT NULL DEFAULT 10,
  referred_restaurants_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  announcement_type text NOT NULL DEFAULT 'update' CHECK (announcement_type IN ('update', 'offer', 'maintenance', 'compliance')),
  target_countries text[] NOT NULL DEFAULT '{ALL}',
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. ENABLE RLS ON ALL NEW TABLES
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_announcements ENABLE ROW LEVEL SECURITY;
