# Misti Agency — Global SaaS Super Admin Control Center (PROJECT_STATE.md)

## Current Status
- Existing Restaurant SaaS (Phases 0–8.5): 100% Preserved & Operational.
- Enterprise Super Admin Control Center (Phases 1–5 Completed):
  - Global Dashboard, MST-REST Registry, Multi-Branch, Docs, 8-Step Wizard, Data Vault, PDF/Excel/CSV/JSON Export Center, ISO 4217 Currencies & Live Exchange Rates, Dual Payment Gateways, Tax & Invoice Center, Languages/RTL/DST Timezones, Domains/DNS/White-Label, Support CRM + Logged Read-Only Inspection, 8-Role RBAC, Security Center, Audit Logs, Backups & Retention, System Health, Growth CRM, Global Analytics.
- **Official QR SaaS Pricing Catalogue (Migration `0019`) COMPLETED:**
  - 4 DB-driven editable plans: **Starter** (₹699/mo, ₹6,990/yr, $19/mo, max 15 tables, 1 owner), **Growth — MOST POPULAR** (₹1,499/mo, ₹14,990/yr, $39/mo, unlimited tables, KDS, billing, staff, exports), **Pro** (₹2,499/mo, ₹24,990/yr, $69/mo), **Enterprise** (₹4,999+/mo, custom pricing, multi-branch).
  - Country-specific pricing matrix (`IN`, `US`, `GB`, `RU`, `AE`, `CA`, `AU`) with zero auto-USD conversion.
  - Editable Free Trial Policy (14 days on Growth, no credit card required, never auto-charges after expiry).
  - Launch Offer (`LAUNCH20`: First 20 Restaurants — 20% OFF First Year) with `coupon_usage_history` and `subscription_plan_price_history`.
  - Backend subscription feature & limit enforcement (`src/lib/billing/planLimits.ts`) wired into table creation, staff creation, and owner data export APIs.
  - Secure future public website pricing API (`GET /api/public/pricing?country=IN|US|...`) exposing only active, non-archived, publicly visible plans.
- **NEXT UP — PHASE 6 (FINAL):** Legal Policy Pages (Privacy/Terms/Refund for Razorpay/Stripe Live Approval), Admin Profile & Global Security Middleware Hardening, Full QA & Vercel Production Go-Live.
