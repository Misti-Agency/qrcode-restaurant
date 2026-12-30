# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phases 0–7: Foundation, Multi-tenant RLS, Auth & Unique Permanent Usernames, Super Admin Oversight + Live Sales Charts, Smart Menu Manager + 3-Sheet Excel Sync, Custom Branded QR Studio (4 templates, center name/logo, fixed `Powered by Misti Agency` footer, PNG & A4 PDF), 52+ World Languages Customer Menu & Cart, Live Orders & 3 Anti-Fake Security Modes (OTP / GPS+WiFi / Manual), Real-Time Operations (Cashier Queue with GPS Map Pin, Dark Kitchen Display Board, Waiter Floor Board, Web Audio Chimes)
  - Phase 8 (Table Billing, GST Invoices, Thermal Receipts & Mode 4 Direct Pay-First UPI):
    - Migration `0012` (`bills` complete invoice columns, `orders.bill_id/is_billed/payment_status/payment_reference`, `pending_payment` lifecycle state, `restaurant_settings` Pay-First UPI & GSTIN fields, Realtime on `bills`)
    - `GET/POST /api/staff/bills`: Consolidates all unbilled orders per table into 1 GST/Service-Charge bill with optional Discount, settles via Cash / Online UPI / Card (feeding Cashier Today-Only split & Owner/Super Admin Sales Charts), auto-resolves table waiter calls, and resets the table session for the next guest
    - `src/lib/billing/receiptPrinter.ts`: 80mm Thermal POS Receipt print view + downloadable PDF invoice with fixed `Powered by Misti Agency` footer
    - `/cashier` upgraded with **Table Billing & Receipts** tab + **Mode 4 Pay-First UPI** (`Payment Verified → Send to Kitchen` auto-logging paid UPI bills)
    - `/owner/billing` (`OWNER_NAV_ITEMS`): Owner toggle for **Mode 4 Direct Pay-First (UPI Before Kitchen)**, Cafe UPI ID with live QR preview, GSTIN, Receipt Footer, and settled invoice history with Reprint/PDF
    - Customer Cart upgraded with `UpiPayFirstBox` (live UPI QR + mobile UPI app deep-link + optional UTR reference) when Pay-First mode is enabled
- Next Up: Phase 9 (Final Security Hardening, Production Polish, Mobile PWA / Vercel Deployment & Go-Live Checklist)

## Key Architectural Decisions
- Bill settlement strictly recalculates subtotal, discount, service charge, and GST server-side from unbilled DB orders; client-supplied totals are never trusted.
- Settling a bill inserts a `payment_status = 'paid'` record into `bills` with `payment_method` in `('cash', 'counter_upi', 'counter_card')` so Cashier Today-Only Counter Collection and Owner/Super Admin sales charts update immediately.
- Mode 4 Direct Pay-First works immediately with any Indian UPI ID (zero gateway KYC delay) via live UPI QR + deep-link + 1-tap Cashier verification.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
