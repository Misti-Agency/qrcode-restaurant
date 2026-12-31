-- ============================================================================
-- MISTI AGENCY — MIGRATION 0020: PHASE 6 LEGAL DOCS, GENERAL SETTINGS & QA
-- ============================================================================

-- 1. PUBLIC LEGAL & COMPLIANCE DOCUMENTS (EDITABLE FROM SUPER ADMIN)
CREATE TABLE IF NOT EXISTS public.legal_documents (
  slug text PRIMARY KEY CHECK (slug IN ('privacy', 'terms', 'refund-policy', 'contact')),
  title text NOT NULL,
  version text NOT NULL DEFAULT '1.0',
  content_markdown text NOT NULL,
  is_published boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.legal_documents (slug, title, version, content_markdown, is_published)
VALUES
  (
    'privacy',
    'Privacy Policy',
    '1.0',
    E'## 1. Overview\nMisti Agency ("we", "our") operates the Misti Orders multi-tenant QR Restaurant SaaS platform.\n\n## 2. Information We Collect\n- **Restaurant Business & Owner Data:** Business name, legal registration details, contact numbers, email, branch addresses, and tax IDs needed to provide SaaS services.\n- **Customer Order Data:** Items ordered, table number, optional cooking notes, and optional billing contact details provided voluntarily during checkout.\n- **Payment Security:** We never store credit/debit card numbers, CVV, or plaintext passwords. Payment gateway API secrets are encrypted at rest using AES-256-GCM.\n\n## 3. Financial & Data Isolation\nEach restaurant tenant is strictly isolated. Restaurant customer food-order payments are processed directly through the respective restaurant''s connected payment gateway and settle directly to that restaurant''s merchant bank account.\n\n## 4. Data Retention & Rights\nTax and invoice records are retained per statutory law. Authorized requests for data access, correction, portability, or deletion can be submitted via our Contact page.',
    true
  ),
  (
    'terms',
    'Terms of Service',
    '1.0',
    E'## 1. SaaS Platform Scope\nMisti Agency provides cloud software for digital QR menus, kitchen order management, table billing, and analytics to registered restaurants on a subscription basis.\n\n## 2. Strict Payment Separation\n- **Subscription Fees:** Restaurants pay Misti Agency monthly, yearly, or custom SaaS subscription fees.\n- **Food Order Payments:** Customer food-order payments are transacted directly between the dining guest and the restaurant via the restaurant''s own payment gateway (e.g., Razorpay, Stripe, UPI, or Cash). Misti Agency does not receive, hold, or settle restaurant food-order funds and does not charge food-order commissions.\n\n## 3. Free Trials & Subscriptions\nDefault trials do not require a credit card and do not automatically charge upon expiry without valid payment authorization. Price updates apply only to new subscriptions or future renewals and never alter previously paid invoices.\n\n## 4. Restaurant Responsibilities\nRestaurants are solely responsible for food quality, menu pricing, applicable local taxes (GST/VAT/Sales Tax), and compliance with local food safety and payment regulations.',
    true
  ),
  (
    'refund-policy',
    'Refund & Cancellation Policy',
    '1.0',
    E'## 1. Misti Agency SaaS Subscriptions\n- **Cancellation:** Restaurant owners may request subscription cancellation before the next billing renewal date. Access continues through the end of the paid period.\n- **Refunds:** Subscription fees already billed are generally non-refundable except in cases of duplicate billing or verified technical failure attributable to Misti Agency, processed within 7–10 business days to the original payment method.\n\n## 2. Restaurant Food Orders (Dining Guests)\nFood orders placed via a restaurant''s QR menu are fulfilled and billed directly by that restaurant. Any food-order cancellation, dispute, or refund must be requested directly from the restaurant counter/owner and is processed through the restaurant''s own payment gateway or cash counter.',
    true
  ),
  (
    'contact',
    'Contact & Business Information',
    '1.0',
    E'## Misti Agency — Global SaaS Support\nFor SaaS subscriptions, enterprise onboarding, billing inquiries, privacy/data requests, or technical support, reach out to our official channels:\n\n- **Company:** Misti Agency\n- **Product:** Misti Orders — Restaurant QR Ordering SaaS\n- **Support Hours:** Monday to Saturday, 10:00 AM – 7:00 PM IST\n- **Escalation:** Existing restaurant owners can raise tracked SLA tickets directly inside their Owner Dashboard → Support.',
    true
  )
ON CONFLICT (slug) DO NOTHING;

-- 2. GENERAL PLATFORM IDENTITY SETTINGS
INSERT INTO public.system_settings (setting_key, setting_value)
VALUES (
  'platform_profile',
  '{
    "companyName": "Misti Agency",
    "productName": "Misti Orders",
    "supportEmail": "agencymisti@gmail.com",
    "supportPhone": "",
    "supportWhatsapp": "",
    "registeredAddress": "Surat, Gujarat, India",
    "websiteUrl": ""
  }'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
