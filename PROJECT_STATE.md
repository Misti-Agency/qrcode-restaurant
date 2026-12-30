# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phases 0–7: Foundation, Multi-tenant RLS, Auth & Unique Permanent Usernames, Super Admin Oversight + Live Sales Charts, Smart Menu Manager + 3-Sheet Excel Sync, Custom Branded QR Studio (fixed `Powered by Misti Agency` footer), 52+ World Languages Customer Menu & Cart, Live Orders & 3 Anti-Fake Security Modes (OTP / GPS+WiFi / Manual), Real-Time Operations (Cashier Queue with GPS Pin, Dark Kitchen Display Board, Waiter Board, Web Audio Chimes)
  - Phase 8 + 8.5 (Global Multi-Currency, Table Billing, Thermal/PDF Receipts, Direct BYOK Payment Gateways & Customer Pay Bill at Table):
    - Migration `0012` & `0013`: Global locale settings (`country_code`, `currency_code`, `currency_symbol`, `timezone`, `tax_label`, `tax_id_label`), AES-256-GCM encrypted BYOK gateway keys (`payment_gateway` = `razorpay` | `stripe` | `none`), `bills` full invoice schema
    - Super Admin Global Locale Control (`/admin/locales` + `PATCH /api/admin/restaurants/locale`): 1-click presets for India (INR ₹ / GST), US (USD $ / Sales Tax), UAE (AED / VAT), UK (GBP £ / VAT), Europe (EUR € / VAT), Canada, Australia, Singapore, Saudi Arabia — automatically applied across Menu, Excel, QR Menu, Receipts & Checkout
    - Owner Direct Gateway & Billing Page (`/owner/billing`): Connect Cafe's own Razorpay or Stripe API keys (100% money goes straight to restaurant bank; Misti Agency only collects subscription), Mode 4 Pay-First UPI option, Tax/Service Charge, Thermal Print & PDF Reprint
    - Customer "Pay Bill at Table" (`GET /api/public/bill`, `POST /api/public/bill/pay`, `POST /api/public/bill/verify`, `CustomerPayBillModal`): Floating `Pay Bill` button after ordering with combined itemized bill, Direct Razorpay Popup / Stripe Checkout / UPI QR + **Pay Cash / Card at Counter** button + instant verified PDF Receipt download
- Next Up: Phase 9 (Final Security Hardening, Legal Policy Pages for Merchant Gateway Approval, Vercel Production Deployment & Go-Live Checklist)

## Key Architectural Decisions
- Pure SaaS Subscription + BYOK Direct-to-Merchant Gateway architecture eliminates Payment Aggregator / escrow compliance risk for Misti Agency.
- Zero external gateway SDK bloat: Razorpay Orders + HMAC-SHA256 verification and Stripe Checkout Sessions run via native server `fetch` + `node:crypto`, with keys encrypted at rest via AES-256-GCM (`src/lib/security/secretVault.ts`).
- Every customer bill supports both Online Gateway and Cash-at-Counter settlement, keeping Cashier Today's Counter Collection and Owner/Super Admin Live Sales Charts in real-time sync.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
